import { useEffect, useState } from "react";
import { Loader2, Save, ShieldCheck, Trash2 } from "lucide-react";
import { LANGUAGES, PROFICIENCY } from "./languages";

const LEVELS = [
  ["school", "School (up to Class 10)"],
  ["senior-school", "Senior school (Class 11–12)"],
  ["undergraduate", "Undergraduate"],
  ["postgraduate", "Postgraduate"],
  ["professional", "Professional / self-study"],
];

const ACCOMMODATIONS = [
  ["dyslexia", "Dyslexia-friendly wording"],
  ["adhd", "Short, structured paragraphs"],
  ["esl", "English as a second language"],
  ["low_vision", "Describe diagrams in words"],
];

const EMPTY = {
  level: "school",
  language: "en",
  preferredLanguage: "en",
  voiceLanguage: "en",
  languageProficiency: "comfortable",
  languagePreferences: { keepEnglishTerms: true, script: "native", pace: "normal" },
  goals: "",
  age: "",
  grade: "",
  curriculum: "",
  subjects: [],
  accommodations: [],
  examDate: "",
};

export default function AIProfilePanel({ api, subjects = [], onToast, onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const payload = await api.profile();
        if (!active || !payload?.profile) return;
        const profile = payload.profile;
        setForm({
          level: profile.level || "school",
          language: profile.language || "en",
          preferredLanguage: profile.preferredLanguage || "en",
          voiceLanguage: profile.voiceLanguage || profile.preferredLanguage || "en",
          languageProficiency: profile.languageProficiency || "comfortable",
          languagePreferences: profile.languagePreferences || { keepEnglishTerms: true, script: "native", pace: "normal" },
          goals: profile.goals || "",
          age: profile.age ?? "",
          grade: profile.grade || "",
          curriculum: profile.curriculum || "",
          subjects: profile.subjects || [],
          accommodations: profile.accommodations || [],
          examDate: profile.examDate || "",
        });
      } catch (error) {
        onToast?.(error.message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [api, onToast]);

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const toggleList = (key, value) => setForm((current) => {
    const list = current[key] || [];
    return { ...current, [key]: list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value] };
  });

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const payload = await api.saveProfile({
        ...form,
        age: form.age === "" ? null : Number(form.age),
        examDate: form.examDate || null,
      });
      onToast?.("Profile saved. Answers will adapt to it.");
      onSaved?.(payload.profile);
    } catch (error) {
      onToast?.(error.message);
    } finally {
      setBusy(false);
    }
  };

  const exportData = async () => {
    try {
      const payload = await api.exportData();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "rakini-ai-data.json";
      link.click();
      URL.revokeObjectURL(url);
      onToast?.("Your AI data was downloaded.");
    } catch (error) {
      onToast?.(error.message);
    }
  };

  const deleteData = async () => {
    try {
      await api.deleteData(confirmDelete);
      setConfirmDelete("");
      onToast?.("Your AI conversations, documents and progress were removed.");
      onSaved?.(null);
    } catch (error) {
      onToast?.(error.message);
    }
  };

  if (loading) {
    return <div className="ai-panel-empty"><Loader2 size={16} className="ai-spin" /><p>Loading your learning profile…</p></div>;
  }

  return (
    <form className="ai-profile" onSubmit={save}>
      <span className="ai-eyebrow">Learning profile</span>
      <p className="ai-hint">The tutor uses this to pick depth, pacing and vocabulary. You can change it any time.</p>

      <label>
        Level
        <select value={form.level} onChange={(event) => update("level", event.target.value)}>
          {LEVELS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>

      <span className="ai-eyebrow">Teaching language</span>
      <p className="ai-hint">Every subject teacher answers in this language. You can still ask in another language or mix two.</p>
      <div className="ai-field-row">
        <label>
          Answer language
          <select
            value={form.preferredLanguage}
            lang={form.preferredLanguage}
            onChange={(event) => update("preferredLanguage", event.target.value)}
          >
            {LANGUAGES.map((language) => (
              <option key={language.id} value={language.id} lang={language.id}>
                {language.id === "en" ? language.label : `${language.native} — ${language.label}`}
              </option>
            ))}
          </select>
        </label>
        <label>
          Voice language
          <select value={form.voiceLanguage} onChange={(event) => update("voiceLanguage", event.target.value)}>
            {LANGUAGES.map((language) => (
              <option key={language.id} value={language.id} lang={language.id}>
                {language.id === "en" ? language.label : `${language.native} — ${language.label}`}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label>
        Language level
        <select value={form.languageProficiency} onChange={(event) => update("languageProficiency", event.target.value)}>
          {PROFICIENCY.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
        </select>
      </label>

      <label className="ai-check">
        <input
          type="checkbox"
          checked={Boolean(form.languagePreferences?.keepEnglishTerms)}
          onChange={(event) => update("languagePreferences", { ...form.languagePreferences, keepEnglishTerms: event.target.checked })}
        />
        Keep the English technical term next to the regional word
      </label>

      <div className="ai-field-row">
        <label>
          Age
          <input type="number" min="5" max="100" value={form.age} onChange={(event) => update("age", event.target.value)} />
        </label>
        <label>
          Class / year
          <input value={form.grade} maxLength={24} placeholder="e.g. Class 10" onChange={(event) => update("grade", event.target.value)} />
        </label>
      </div>

      <label>
        Curriculum
        <input value={form.curriculum} maxLength={60} placeholder="e.g. CBSE, IB, state board" onChange={(event) => update("curriculum", event.target.value)} />
      </label>

      <label>
        Exam date
        <input type="date" value={form.examDate} onChange={(event) => update("examDate", event.target.value)} />
      </label>

      <label>
        Goal
        <textarea rows={2} maxLength={500} value={form.goals} placeholder="e.g. pass Class 12 physics with 80%" onChange={(event) => update("goals", event.target.value)} />
      </label>

      <span className="ai-eyebrow">Subjects</span>
      <div className="ai-chips">
        {subjects.map((subject) => (
          <button
            key={subject.id}
            type="button"
            className={`ai-chip${form.subjects.includes(subject.id) ? " ai-chip-active" : ""}`}
            onClick={() => toggleList("subjects", subject.id)}
          >
            {subject.name}
          </button>
        ))}
      </div>

      <span className="ai-eyebrow">Accessibility</span>
      <div className="ai-chips">
        {ACCOMMODATIONS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`ai-chip${form.accommodations.includes(id) ? " ai-chip-active" : ""}`}
            onClick={() => toggleList("accommodations", id)}
          >
            {label}
          </button>
        ))}
      </div>

      <button type="submit" className="ai-button ai-button-primary" disabled={busy}>
        {busy ? <Loader2 size={15} className="ai-spin" /> : <Save size={15} />} Save profile
      </button>

      <span className="ai-eyebrow">Your data</span>
      <div className="ai-privacy">
        <button type="button" className="ai-button" onClick={exportData}><ShieldCheck size={15} /> Export my AI data</button>
        <div className="ai-danger">
          <input
            value={confirmDelete}
            placeholder="Type DELETE"
            onChange={(event) => setConfirmDelete(event.target.value)}
            aria-label="Type DELETE to confirm"
          />
          <button type="button" className="ai-button ai-button-danger" disabled={confirmDelete.trim().toUpperCase() !== "DELETE"} onClick={deleteData}>
            <Trash2 size={15} /> Delete my AI data
          </button>
        </div>
        <p className="ai-hint">Deleting removes your conversations, uploaded documents, progress and profile from the AI store.</p>
      </div>
    </form>
  );
}
