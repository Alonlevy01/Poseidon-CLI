"""Thread-safe shared model-call budget for Poseidon main agent, subagents, and reviewer."""

from __future__ import annotations

import threading
from dataclasses import dataclass, field


class BudgetExceededError(RuntimeError):
    """Raised when reserving a model call would exceed the shared call allowance."""


@dataclass(frozen=True)
class ReservedCall:
    """Audit token for a single reserved model call."""

    call_index: int
    owner: str
    purpose: str


@dataclass
class SharedCallBudget:
    """Thread-safe model-call budget shared across parent agent, parallel subagents, and reviewer."""

    max_calls: int
    _lock: threading.Lock = field(default_factory=threading.Lock, init=False, repr=False)
    _used: int = field(default=0, init=False)
    _history: list[ReservedCall] = field(default_factory=list, init=False)

    def __post_init__(self) -> None:
        if self.max_calls < 1:
            raise ValueError("max_calls must be at least 1.")

    def reserve(self, owner: str = "main", purpose: str = "chat") -> ReservedCall:
        """Atomically reserve one call slot BEFORE sending an LLM request."""
        with self._lock:
            if self._used >= self.max_calls:
                raise BudgetExceededError(
                    f"Shared model-call budget exhausted ({self._used}/{self.max_calls}) "
                    f"before '{owner}' could execute '{purpose}'."
                )
            self._used += 1
            rec = ReservedCall(call_index=self._used, owner=owner, purpose=purpose)
            self._history.append(rec)
            return rec

    @property
    def used_calls(self) -> int:
        with self._lock:
            return self._used

    @property
    def remaining_calls(self) -> int:
        with self._lock:
            return max(0, self.max_calls - self._used)

    def snapshot(self) -> dict[str, object]:
        with self._lock:
            return {
                "max_calls": self.max_calls,
                "used_calls": self._used,
                "remaining_calls": max(0, self.max_calls - self._used),
                "history": [
                    {"call_index": r.call_index, "owner": r.owner, "purpose": r.purpose}
                    for r in self._history
                ],
            }
