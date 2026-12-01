"use client";
import { useState } from "react";
import Sidebar from "../../components/Sidebar";
import SpeechToSign from "../../components/SpeechToSign";
import CaptionBox, { makeCaption } from "../../components/CaptionBox";

export default function SpeechToSignPage() {
  const [items, setItems] = useState([]);

  // Called by SpeechToSign every time a translation is finished
  function addTranslation(text) {
    setItems((old) => [...old, makeCaption("Speech→Sign", text)]);
  }

  return (
    <main className="app-shell">
      <Sidebar />
      <div className="min-w-0 space-y-6">
        <div>
          <p className="eyebrow">AI Translation</p>
          <h1 className="mt-1 text-3xl font-extrabold">Speech to Sign Language</h1>
          <p className="muted mt-2">Speak into the microphone and watch the AI translate your words into Indian Sign Language animations.</p>
        </div>
        <SpeechToSign onTranslated={addTranslation} />
        <CaptionBox items={items} onClear={() => setItems([])} title="Translation history" emptyText="Translations will appear here after you start speaking." />
      </div>
    </main>
  );
}
