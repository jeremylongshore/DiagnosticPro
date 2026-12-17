import { useState } from "react";
import type { FormData } from "./DiagnosticForm";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

type Profile = Pick<FormData, "equipmentType" | "make" | "model" | "year" | "mileageHours" | "previousRepairs">;
type Entry = { name: string; profile: Profile };
const key = "diagnosticpro.garage.v1";

function read(): Entry[] {
  const data = JSON.parse(localStorage.getItem(key) || "[]");
  if (!Array.isArray(data) || !data.every(item => typeof item?.name === "string" &&
    ["equipmentType","make","model","year","mileageHours","previousRepairs"].every(k => typeof item.profile?.[k] === "string"))) {
    throw Error("Invalid garage");
  }
  return data;
}

export default function Garage({ data, onLoadProfile }: { data: FormData; onLoadProfile: (p: Profile) => void }) {
  const [entries, setEntries] = useState<Entry[]>(() => {
    try { return read(); } catch { return []; }
  });
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const exists = entries.some(e => e.name === name.trim());
  function write(remove: boolean) {
    const { equipmentType, make, model, year, mileageHours, previousRepairs } = data;
    try {
      const next = read().filter(e => e.name !== name.trim());
      if (!remove) next.push({name: name.trim(), profile: { equipmentType, make, model, year, mileageHours, previousRepairs }});
      localStorage.setItem(key, JSON.stringify(next));
      setEntries(next);
      setMessage(remove ? "Removed from this browser. Current form unchanged." : "Saved on this browser.");
      if (remove) setName("");
    } catch {
      setMessage("Couldn’t update this browser’s garage. You can still get a report.");
    }
  }
  return <details className="border-y py-3">
    <summary className="cursor-pointer font-medium text-primary">My garage · {entries.length ? entries.length + " saved" : "Save for next time"}</summary>
    <div className="space-y-3 mt-3 text-sm">
      <p>On this browser only. Anyone using it can see saved details. Save type, make, model, year, mileage and previous repairs. Leave out personal details.</p>
      {entries.map(({name: label, profile}) => <button key={label} type="button" className="block underline text-left break-all py-2" onClick={() => {
        onLoadProfile(profile);
        setName(label);
        setMessage("Loaded. Check mileage and previous repairs before review.");
      }}>Use {label} · {profile.year} {profile.make} {profile.model} {profile.mileageHours}</button>)}
      <p>Loading replaces equipment and repair details. Your issue description and sound stay in the form.</p>
      <Input aria-label="Garage nickname" placeholder="Nickname, e.g. Work truck" maxLength={45} value={name} onChange={e => { setName(e.target.value); setMessage(""); }}/>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={!name.trim() || !data.equipmentType} onClick={() => write(false)}>{exists ? "Update saved details" : "Save equipment"}</Button>
        {exists && <Button type="button" variant="ghost" onClick={() => write(true)}>Forget saved details</Button>}
      </div>
      <p role="status">{message}</p>
    </div>
  </details>;
}
