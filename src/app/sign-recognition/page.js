"use client";
import { useState } from "react";
import Sidebar from "../../components/Sidebar";
import SignRecognition from "../../components/SignRecognition";
import CaptionBox, { makeCaption } from "../../components/CaptionBox";

export default function SignRecognitionPage() {
  const [items, setItems] = useState([]);

  // Called by SignRecognition when a sign is recognized and spoken
  function addRecognized(text) {
    setItems((old) => [...old, makeCaption("Sign Recognition", text)]);
  }

  return (
    <main className="app-shell">
      <Sidebar />
      <div className="min-w-0 space-y-6">
        <div>
          <p className="eyebrow">AI Recognition</p>
          <h1 className="mt-1 text-3xl font-extrabold">Sign Recognition</h1>
          <p className="muted mt-2">Sign in front of the webcam. SignBridge waits until your hand is steady, builds a correct sentence and speaks it. Train your own signs to make it more accurate.</p>
        </div>
        <SignRecognition onRecognized={addRecognized} />
        <CaptionBox items={items} onClear={() => setItems([])} title="Recognized text" emptyText="Recognized text will appear here after you start signing." />
      </div>
    </main>
  );
}
