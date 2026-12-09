export const assistantVoiceOptions = [
  { id: "india_female_warm", label: "Indian English · Female · Warm" },
  { id: "india_female_soft", label: "Indian English · Female · Soft" },
  { id: "india_male_warm", label: "Indian English · Male · Warm" },
  { id: "india_male_soft", label: "Indian English · Male · Soft" },
  { id: "india_auto", label: "Indian English · Best available voice" },
] as const;

export type AssistantVoiceId = (typeof assistantVoiceOptions)[number]["id"];
export type AssistantVoice = SpeechSynthesisVoice;

const femaleHints = /female|woman|heera|neerja|aditi|samantha|zira|aria|jenny|kavya|priya/i;
const maleHints = /male|man|ravi|prabhat|david|mark|guy|james|daniel|alex/i;

export function resolveAssistantVoice(id: AssistantVoiceId | string, voices: AssistantVoice[]) {
  const india = voices.filter((voice) => voice.lang.toLowerCase().replaceAll("_", "-").startsWith("en-in"));
  const gender = id.includes("female") ? "female" : id.includes("male") ? "male" : null;
  const hints = gender === "female" ? femaleHints : maleHints;
  const candidates = gender ? india.filter((voice) => hints.test(voice.name)) : [];
  const voice = candidates[0]
    ?? (gender ? voices.find((item) => hints.test(item.name) && item.lang.toLowerCase().startsWith("en")) : undefined)
    ?? (gender ? india.find((item) => !femaleHints.test(item.name) && !maleHints.test(item.name)) : undefined)
    ?? india[0]
    ?? voices.find((item) => item.lang.toLowerCase().startsWith("en-in"))
    ?? voices.find((item) => item.lang.toLowerCase().startsWith("en"));
  return { voice, lang: voice?.lang || "en-IN", rate: id.includes("soft") ? 0.88 : 0.93, pitch: id.includes("soft") ? 1.02 : 1 };
}

// ---------------------------------------------------------------- clear Indian cloud voices (Sarvam Bulbul)

export type AssistantStyle = "english" | "hindi" | "hinglish";
export type CloudVoice = { id: string; name: string; gender: "female" | "male"; note: string };

/** Same list as the server (VoiceService::VOICES). */
export const cloudVoices: CloudVoice[] = [
  { id: "sarvam:priya", name: "Priya", gender: "female", note: "Warm, friendly" },
  { id: "sarvam:ishita", name: "Ishita", gender: "female", note: "Clear, confident" },
  { id: "sarvam:shreya", name: "Shreya", gender: "female", note: "Bright, cheerful" },
  { id: "sarvam:neha", name: "Neha", gender: "female", note: "Calm, soft" },
  { id: "sarvam:kavya", name: "Kavya", gender: "female", note: "Young, lively" },
  { id: "sarvam:simran", name: "Simran", gender: "female", note: "Polished, professional" },
  { id: "sarvam:shubh", name: "Shubh", gender: "male", note: "Warm, friendly" },
  { id: "sarvam:aditya", name: "Aditya", gender: "male", note: "Clear, confident" },
  { id: "sarvam:rahul", name: "Rahul", gender: "male", note: "Calm, steady" },
  { id: "sarvam:rohan", name: "Rohan", gender: "male", note: "Young, energetic" },
  { id: "sarvam:manan", name: "Manan", gender: "male", note: "Deep, assured" },
  { id: "sarvam:kabir", name: "Kabir", gender: "male", note: "Polished, professional" },
];
export const isCloudVoice = (id: string | null | undefined) => !!id && id.startsWith("sarvam:");
/** The device voice to use if the cloud voice can't play (same gender). */
export const deviceFallbackFor = (id: string): AssistantVoiceId => isCloudVoice(id) ? (cloudVoices.find(v => v.id === id)?.gender === "male" ? "india_male_warm" : "india_female_warm") : (id as AssistantVoiceId);

export function sampleLine(style: AssistantStyle, name: string, person = ""): string {
  const who = person ? ` ${person.split(/\s+/)[0]}` : "";
  if (style === "hindi") return `नमस्ते${who}! मैं ${name} हूँ। आज आपकी दो मीटिंग हैं, और कल बिजली का बिल भरना है।`;
  if (style === "hinglish") return `Hi${who}! Main ${name} hoon. Aaj aapki do meetings hain, aur kal electricity ka bill due hai.`;
  return `Hi${who}! I'm ${name}. You have two meetings today, and your electricity bill is due tomorrow.`;
}

let currentAudio: HTMLAudioElement | null = null;
let currentUrl = "";
export function stopCloudVoice() {
  if (currentAudio) { currentAudio.onended = null; currentAudio.onerror = null; currentAudio.pause(); currentAudio = null; }
  if (currentUrl) { URL.revokeObjectURL(currentUrl); currentUrl = ""; }
}

/**
 * Speak with the clear cloud voice. Resolves true when it played to the end, false if the app should use the device voice
 * (not on a paid plan, no key yet, offline…). `reason` explains why, for the settings page.
 */
export async function playCloudVoice(text: string, opts: { voice: string; style: AssistantStyle; pace?: number; onStart?: () => void }): Promise<{ played: boolean; reason?: string }> {
  stopCloudVoice();
  let response: Response;
  try {
    response = await fetch("/api/backend/assistant/speak", { method: "POST", headers: { "Content-Type": "application/json", Accept: "audio/mpeg, application/json" }, body: JSON.stringify({ text, voice: opts.voice, style: opts.style, pace: opts.pace ?? 1 }) });
  } catch { return { played: false, reason: "Offline — using your device voice." }; }
  const type = response.headers.get("Content-Type") ?? "";
  if (!response.ok || !type.includes("audio")) {
    const data = await response.json().catch(() => ({}));
    return { played: false, reason: data.message };
  }
  const blob = await response.blob();
  currentUrl = URL.createObjectURL(blob);
  const audio = new Audio(currentUrl);
  currentAudio = audio;
  return new Promise(resolve => {
    audio.onended = () => { if (currentAudio === audio) stopCloudVoice(); resolve({ played: true }); };
    audio.onerror = () => { if (currentAudio === audio) stopCloudVoice(); resolve({ played: false, reason: "The audio couldn’t play." }); };
    audio.play().then(() => opts.onStart?.()).catch(() => { stopCloudVoice(); resolve({ played: false, reason: "Your browser blocked audio — tap ▶ once to allow sound." }); });
  });
}
