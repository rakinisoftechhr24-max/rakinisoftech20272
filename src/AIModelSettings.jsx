import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, KeyRound, Loader2, PlugZap, ShieldCheck } from "lucide-react";

// Administrator view of the model layer: which provider answers, with which model,
// whether a key is stored, and whether a fallback exists. Keys are write-only from
// the browser's point of view — the server returns a masked form.
export default function AIModelSettings({ api, onToast }) {
  const [directory, setDirectory] = useState(null);
  const [form, setForm] = useState({ provider: "", model: "", apiKey: "", baseUrl: "", fallbackProvider: "", temperature: 0.3, maxTokens: 1600 });
  const [busy, setBusy] = useState(false);
  const [probe, setProbe] = useState(null);

  const load = useCallback(async () => {
    try {
      const payload = await api.admin.providers();
      setDirectory(payload);
      setForm((current) => ({
        ...current,
        provider: payload.savedProvider || payload.active || "openai",
        model: payload.savedModel || "",
        apiKey: "",
        baseUrl: payload.savedBaseUrl || "",
        fallbackProvider: payload.fallbackProvider || "",
        fallbackBaseUrl: payload.fallbackBaseUrl || "",
        temperature: payload.temperature ?? 0.3,
        maxTokens: payload.maxTokens ?? 1600,
      }));
    } catch (error) {
      onToast?.(error.message);
    }
  }, [api, onToast]);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    setBusy(true);
    try {
      const payload = await api.admin.saveProvider(form);
      setDirectory(payload.directory);
      setForm((current) => ({ ...current, apiKey: "" }));
      onToast?.(payload.saved.provider ? "Model settings saved." : "Model settings cleared.");
    } catch (error) {
      onToast?.(error.message);
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    setProbe(null);
    try {
      const result = await api.admin.testProvider({ provider: form.provider, model: form.model, apiKey: form.apiKey || undefined, baseUrl: form.baseUrl || undefined });
      setProbe(result);
    } catch (error) {
      onToast?.(error.message);
    } finally {
      setBusy(false);
    }
  };

  if (!directory) return <div className="ai-studio-card"><p className="ai-hint"><Loader2 size={15} className="ai-spin" /> Reading model settings…</p></div>;

  const activeProvider = directory.providers.find((provider) => provider.id === form.provider);

  return (
    <div className="ai-studio">
      <div className="ai-studio-card">
        <h3>Language model</h3>
        <p className="ai-hint">
          {directory.active
            ? `Answering with ${directory.providers.find((entry) => entry.id === directory.active)?.label}${directory.savedModel ? ` (${directory.savedModel})` : ""}.`
            : "No model is connected. Answers come from the verified notes and symbolic tools until a key is added here."}
        </p>
        <div className="ai-studio-controls">
          <label>
            Provider
            <select value={form.provider} onChange={(event) => setForm({ ...form, provider: event.target.value, model: "" })}>
              {directory.providers.map((provider) => (
                <option key={provider.id} value={provider.id}>
                  {provider.label}{provider.hasEnvKey ? " · key in server env" : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            Model
            <input
              list="ai-model-options"
              placeholder={activeProvider?.defaultModel || "model name"}
              value={form.model}
              onChange={(event) => setForm({ ...form, model: event.target.value })}
            />
            <datalist id="ai-model-options">
              {(activeProvider?.models || []).map((model) => <option key={model} value={model} />)}
            </datalist>
          </label>
          <label>
            API key
            <input
              type="password"
              placeholder={directory.savedKey || (activeProvider?.hasEnvKey ? `from env: ${activeProvider.envKeyPreview}` : "paste the key")}
              value={form.apiKey}
              onChange={(event) => setForm({ ...form, apiKey: event.target.value })}
              autoComplete="off"
            />
          </label>
          <label>
            Base URL
            <input
              placeholder={activeProvider?.baseUrl || "https://…"}
              value={form.baseUrl}
              onChange={(event) => setForm({ ...form, baseUrl: event.target.value })}
            />
          </label>
          <label>
            Fallback provider
            <select value={form.fallbackProvider} onChange={(event) => setForm({ ...form, fallbackProvider: event.target.value })}>
              <option value="">None</option>
              {directory.providers.filter((provider) => provider.id !== form.provider).map((provider) => (
                <option key={provider.id} value={provider.id}>{provider.label}</option>
              ))}
            </select>
          </label>
          <label>
            Fallback base URL
            <input
              placeholder="only needed for a custom or local fallback"
              value={form.fallbackBaseUrl || ""}
              onChange={(event) => setForm({ ...form, fallbackBaseUrl: event.target.value })}
            />
          </label>
          <label>
            Temperature
            <input type="number" step="0.1" min="0" max="1.5" value={form.temperature} onChange={(event) => setForm({ ...form, temperature: event.target.value })} />
          </label>
        </div>
        <div className="ai-studio-actions">
          <button className="ai-button ai-button-primary" onClick={save} disabled={busy}>
            {busy ? <Loader2 size={15} className="ai-spin" /> : <ShieldCheck size={15} />} Save settings
          </button>
          <button className="ai-button" onClick={test} disabled={busy}>
            {busy ? <Loader2 size={15} className="ai-spin" /> : <PlugZap size={15} />} Test connection
          </button>
        </div>
        {probe && (
          <p className={`ai-hint ${probe.ok ? "ai-probe-ok" : "ai-probe-bad"}`}>
            {probe.ok
              ? <><CheckCircle2 size={14} /> Reached {probe.model} in {probe.ms} ms — it said “{probe.sample}”.</>
              : <>Test failed{Number.isFinite(probe.ms) ? ` after ${probe.ms} ms` : ""}: {probe.error}</>}
          </p>
        )}
        <p className="ai-hint">
          <KeyRound size={13} /> Keys are stored server-side and never returned to the browser.
          {activeProvider?.keyUrl ? <> Get one at <a href={activeProvider.keyUrl} target="_blank" rel="noreferrer">{activeProvider.keyUrl}</a>.</> : null}
        </p>
      </div>

      <div className="ai-studio-card">
        <h3>Provider status</h3>
        <table className="ai-table">
          <thead>
            <tr><th>Provider</th><th>Key</th><th>Chat</th><th>Speech</th><th>Active</th></tr>
          </thead>
          <tbody>
            {directory.providers.map((provider) => (
              <tr key={provider.id}>
                <td>{provider.label}</td>
                <td>{provider.hasEnvKey ? `env ${provider.envKeyPreview}` : "—"}</td>
                <td>{provider.supported.chat ? "yes" : "—"}</td>
                <td>{provider.supported.speech ? "yes" : "—"}</td>
                <td>{provider.active ? "active" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="ai-studio-card">
        <h3>Teaching voices</h3>
        <p className="ai-hint">Every clip is generated by a speech model and labelled synthetic; Rakini never presents a model voice as a human recording.</p>
        <table className="ai-table">
          <thead>
            <tr><th>Voice provider</th><th>Status</th><th>Languages</th></tr>
          </thead>
          <tbody>
            {directory.speech.providers.map((provider) => (
              <tr key={provider.id}>
                <td>{provider.label}</td>
                <td>{provider.configured ? "ready" : provider.needsKey ? "needs a key" : "unavailable"}</td>
                <td>{provider.languages.map((code) => code.toUpperCase()).join(" · ") || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="ai-hint">
          Punjabi is not covered by the key-free neural voices: connect Google Cloud Text-to-Speech or ElevenLabs for it, and the browser voice is used until then.
        </p>
      </div>
    </div>
  );
}
