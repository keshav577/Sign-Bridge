"use client";
import { useState } from "react";
import Sidebar from "../../components/Sidebar";
import LiveCommunication from "../../components/LiveCommunication";
import CaptionBox, { makeCaption } from "../../components/CaptionBox";

export default function LiveCommunicationPage() {
  const [items, setItems] = useState([]);

  // Called by LiveCommunication for each message in either direction
  function addMessage(source, text) {
    setItems((old) => [...old, makeCaption(source, text)]);
  }

  return (
    <main className="app-shell">
      <Sidebar />
      <div className="min-w-0 space-y-6">
        <div>
          <p className="eyebrow">Two-way Bridge</p>
          <h1 className="mt-1 text-3xl font-extrabold">Live Communication</h1>
          <p className="muted mt-2">Real-time two-way communication between hearing and deaf people. Speak and sign on the same screen.</p>
        </div>
        <LiveCommunication onMessage={addMessage} />
        <CaptionBox items={items} onClear={() => setItems([])} title="Communication log" emptyText="Messages will appear here when communication begins." />
      </div>
    </main>
  );
}
