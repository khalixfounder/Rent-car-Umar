import { useState } from "react";
import { Camera, X } from "lucide-react";
import { api } from "../api";
import { photoUrl, readPhoto } from "../lib";

/** Car condition photos taken on a phone at handover or return. Each one is uploaded as soon as it is picked. */
export function PhotoUploader({ value, onChange, onError }: { value: string[]; onChange: (ids: string[]) => void; onError: (message: string) => void }) {
  const [busy, setBusy] = useState(0);
  const pick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])].filter((file) => file.type.startsWith("image/"));
    event.target.value = "";
    if (value.length + files.length > 16) { onError("Ko‘pi bilan 16 ta rasm."); return; }
    setBusy((count) => count + files.length);
    const added: string[] = [];
    for (const file of files) {
      try {
        added.push((await api.uploadPhoto(await readPhoto(file))).id);
      } catch (error) {
        onError(error instanceof Error ? error.message : "Rasm yuklanmadi.");
      } finally {
        setBusy((count) => count - 1);
      }
    }
    if (added.length) onChange([...value, ...added]);
  };
  return <div className="a-photos full">
    <span className="a-photos-label">Avtomobil rasmlari <small>old, orqa, ikki yon, salon va shikastlar</small></span>
    <div className="a-photos-grid">
      {value.map((id) => <figure key={id}><img src={photoUrl(id)} alt="Avtomobil holati" /><button type="button" className="a-photo-remove" aria-label="Rasmni olib tashlash" onClick={() => onChange(value.filter((item) => item !== id))}><X size={14} /></button></figure>)}
      {Array.from({ length: busy }, (_, index) => <figure key={`busy${index}`} className="loading"><span /></figure>)}
      <label className="a-photo-add"><Camera size={22} /><span>Rasm qo‘shish</span><input type="file" accept="image/*" multiple aria-label="Avtomobil rasmini qo‘shish" onChange={(event) => void pick(event)} /></label>
    </div>
  </div>;
}

export function PhotoStrip({ ids }: { ids?: string[] }) {
  if (!ids?.length) return null;
  return <div className="a-photos-strip">{ids.map((id) => <a key={id} href={photoUrl(id)} target="_blank" rel="noreferrer"><img src={photoUrl(id)} alt="Avtomobil holati" loading="lazy" /></a>)}</div>;
}
