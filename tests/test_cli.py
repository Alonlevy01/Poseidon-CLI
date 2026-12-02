"""CLI smoke tests for Poseidon-CLI."""

from typer.testing import CliRunner

from poseidon.cli.app import app

runner = CliRunner()


def test_cli_help_displays_branding() -> None:
    result = runner.invoke(app, ["--help"])
    assert result.exit_code == 0
    assert "Poseidon-CLI" in result.output
    assert "chat" in result.output
    assert "run" in result.output


def test_cli_version_command() -> None:
    result = runner.invoke(app, ["version"])
    assert result.exit_code == 0
    assert "Poseidon-CLI" in result.output


def test_cli_models_command() -> None:
    result = runner.invoke(app, ["models"])
    assert result.exit_code == 0
    assert "nvidia/nemotron-3.5-super-vl:free" in result.output


def test_read_piped_stdin_returns_piped_text(monkeypatch) -> None:
    """Piped stdin is read on every platform (regression: select() crashed on Windows pipes)."""
    import io

    from poseidon.cli import app as app_module

    fake = io.StringIO("diff --git a/x b/x\n")
    fake.isatty = lambda: False  # type: ignore[method-assign]
    monkeypatch.setattr(app_module.sys, "stdin", fake)
    monkeypatch.setattr(app_module.sys, "platform", "win32")  # exercise the thread path
    assert app_module._read_piped_stdin(wait_seconds=1.0) == "diff --git a/x b/x"
