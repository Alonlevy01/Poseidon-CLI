import type { PoseidonState, ProvidersPayload } from "../types/poseidon";

export interface GroupedModels {
  localOnline: Array<{ id: string; label: string }>;
  customSaved: string[];
  cloudRecommended: Array<{ id: string; notes: string }>;
  allIds: string[];
}

export function buildModelOptions(
  state: PoseidonState | null,
  providers: ProvidersPayload | null
): GroupedModels {
  const seen = new Set<string>();
  const localOnline: Array<{ id: string; label: string }> = [];

  if (providers?.local) {
    for (const [runtime, info] of Object.entries(providers.local)) {
      const runtimeLabel =
        runtime === "lmstudio" && info.base_url.includes("8080")
          ? "MyQwenEngine"
          : runtime;
      for (const mid of info.models || []) {
        if (!seen.has(mid)) {
          seen.add(mid);
          localOnline.push({ id: mid, label: `${mid} (${runtimeLabel})` });
        }
      }
    }
  }

  const customSaved: string[] = [];
  for (const mid of state?.custom_models || []) {
    if (!seen.has(mid)) {
      seen.add(mid);
      customSaved.push(mid);
    }
  }

  const cloudRecommended: Array<{ id: string; notes: string }> = [];
  for (const m of state?.recommended_models || []) {
    if (!seen.has(m.id)) {
      seen.add(m.id);
      cloudRecommended.push({ id: m.id, notes: m.notes });
    }
  }

  if (state?.model && !seen.has(state.model)) {
    seen.add(state.model);
    customSaved.unshift(state.model);
  }

  return {
    localOnline,
    customSaved,
    cloudRecommended,
    allIds: Array.from(seen),
  };
}
