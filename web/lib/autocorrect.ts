/**
 * Kriyabot autocorrect: fixes common English typos as you type, in every text box.
 * Only whole words that are certainly wrong are changed (a fixed list, no guessing),
 * so names, Hindi, Hinglish, bill numbers and codes are never touched.
 */

const TYPOS: Record<string, string> = {
  // Everyday words
  teh: "the", hte: "the", taht: "that", thier: "their", theyre: "they're", wiht: "with", adn: "and", nad: "and",
  fo: "of", jsut: "just", becuase: "because", becasue: "because", beacuse: "because", becuse: "because",
  recieve: "receive", recieved: "received", reciept: "receipt", reciepts: "receipts", receit: "receipt", reciet: "receipt",
  beleive: "believe", belive: "believe", acheive: "achieve", acheived: "achieved", wierd: "weird", freind: "friend", freinds: "friends",
  untill: "until", unitl: "until", alot: "a lot", aswell: "as well", infront: "in front", incase: "in case", atleast: "at least",
  definately: "definitely", definitly: "definitely", defintely: "definitely", seperate: "separate", seperately: "separately",
  occured: "occurred", occuring: "occurring", occurance: "occurrence", wich: "which", whcih: "which", wihch: "which",
  waht: "what", whta: "what", woudl: "would", wouldnt: "wouldn't", coudl: "could", couldnt: "couldn't", shoudl: "should", shouldnt: "shouldn't",
  dont: "don't", doesnt: "doesn't", didnt: "didn't", cant: "can't", wont: "won't", isnt: "isn't", arent: "aren't", wasnt: "wasn't",
  werent: "weren't", havent: "haven't", hasnt: "hasn't", im: "I'm", ive: "I've", youre: "you're", thats: "that's", whats: "what's",
  i: "I", "i'm": "I'm", "i've": "I've", "i'll": "I'll", "i'd": "I'd",
  knwo: "know", konw: "know", nkow: "know", thnak: "thank", thnaks: "thanks", thakns: "thanks", tahnks: "thanks",
  pleae: "please", pleas: "please", plese: "please", pelase: "please",
  beggining: "beginning", begining: "beginning", buisness: "business", bussiness: "business", busines: "business",
  calender: "calendar", calander: "calendar", calandar: "calendar", collegue: "colleague", colleage: "colleague", comming: "coming",
  commited: "committed", committe: "committee", commitee: "committee", completly: "completely", concious: "conscious",
  enviroment: "environment", enviornment: "environment", existance: "existence", experiance: "experience", familar: "familiar",
  finaly: "finally", foriegn: "foreign", fourty: "forty", goverment: "government", gaurd: "guard",
  happend: "happened", harrass: "harass", immediatly: "immediately", imediately: "immediately", independant: "independent",
  intrest: "interest", knowlege: "knowledge", liason: "liaison", libary: "library", lisence: "licence", maintainance: "maintenance",
  maintenence: "maintenance", millenium: "millennium", neccessary: "necessary", necesary: "necessary", neccesary: "necessary",
  noticable: "noticeable", ocasion: "occasion", oppurtunity: "opportunity", opportunty: "opportunity", posession: "possession",
  prefered: "preferred", priviledge: "privilege", probaly: "probably", probly: "probably", publically: "publicly", realy: "really",
  reccomend: "recommend", recomend: "recommend", refered: "referred", relevent: "relevant", rember: "remember", remeber: "remember",
  resturant: "restaurant", restraunt: "restaurant", sentance: "sentence", similiar: "similar", sincerly: "sincerely", succesful: "successful",
  successfull: "successful", sucessful: "successful", supercede: "supersede", suprise: "surprise", truely: "truly", tounge: "tongue",
  usualy: "usually", vaccum: "vacuum", writting: "writing", writen: "written", yeild: "yield", accross: "across", adress: "address",
  addres: "address", agian: "again", agin: "again", allready: "already", alredy: "already", amoung: "among", anual: "annual",
  apparantly: "apparently", arguement: "argument", basicly: "basically", catagory: "category", cemetary: "cemetery", cheif: "chief",
  completley: "completely", concensus: "consensus", decison: "decision", desicion: "decision", diffrent: "different", diffrence: "difference",
  dissapoint: "disappoint", embarass: "embarrass", excercise: "exercise", exersize: "exercise", explaination: "explanation",
  febuary: "February", feburary: "February", wensday: "Wednesday", wednsday: "Wednesday", wedensday: "Wednesday", thrusday: "Thursday",
  thursady: "Thursday", firday: "Friday", fridya: "Friday", saturaday: "Saturday", satuday: "Saturday", sundya: "Sunday", mondya: "Monday",
  tuesady: "Tuesday", tusday: "Tuesday", janurary: "January", januray: "January", agust: "August", septmber: "September", octber: "October",
  novmber: "November", decmber: "December", decemeber: "December",
  // Planning & meetings
  tommorow: "tomorrow", tomorow: "tomorrow", tommorrow: "tomorrow", tomorrw: "tomorrow", tomrrow: "tomorrow", tomorroww: "tomorrow",
  yesterady: "yesterday", yestarday: "yesterday", yesturday: "yesterday", todya: "today", tody: "today",
  meetign: "meeting", meting: "meeting", meetng: "meeting", meetig: "meeting", metting: "meeting", meetigns: "meetings",
  shedule: "schedule", schedual: "schedule", scedule: "schedule", schdule: "schedule", sechdule: "schedule", reschedual: "reschedule",
  appointmnet: "appointment", appoinment: "appointment", apointment: "appointment", appointement: "appointment",
  remider: "reminder", reminer: "reminder", remidner: "reminder", reminde: "reminder", remaind: "remind",
  deadine: "deadline", dealine: "deadline", deadlien: "deadline", priorty: "priority", prority: "priority", importnat: "important", importent: "important",
  urgnet: "urgent", ugrent: "urgent", compleet: "complete", complte: "complete", compelte: "complete", finsh: "finish", finsih: "finish",
  submitt: "submit", sumbit: "submit", presentaion: "presentation", presentaton: "presentation", projcet: "project", porject: "project", proejct: "project",
  taks: "task", tsak: "task", tasl: "task", stauts: "status", statsu: "status", updaet: "update", upadte: "update", udpate: "update",
  discusion: "discussion", disscussion: "discussion", disucss: "discuss", clinet: "client", cleint: "client", custmer: "customer", cusotmer: "customer",
  confrence: "conference", conferance: "conference", interveiw: "interview", intervew: "interview", followup: "follow-up", folow: "follow",
  emial: "email", emali: "email", emal: "email", messsage: "message", mesage: "message", repley: "reply", rply: "reply",
  phoen: "phone", hpone: "phone", numbr: "number", nubmer: "number", docuemnt: "document", documnet: "document", attachement: "attachment",
  // Money
  expence: "expense", expens: "expense", expanse: "expense", expences: "expenses", expneses: "expenses", incmoe: "income", incom: "income",
  salery: "salary", sallary: "salary", salry: "salary", payemnt: "payment", paymnet: "payment", paymet: "payment", pyment: "payment",
  recharg: "recharge", rechage: "recharge", electrcity: "electricity", electricty: "electricity", elecricity: "electricity", electircity: "electricity",
  groceris: "groceries", grocries: "groceries", grocceries: "groceries", groceires: "groceries", vegitables: "vegetables", vegetabels: "vegetables",
  medicin: "medicine", medcine: "medicine", medecine: "medicine", hospitl: "hospital", hosptial: "hospital", insurence: "insurance", insurnace: "insurance",
  invocie: "invoice", invioce: "invoice", inovice: "invoice", ammount: "amount", amout: "amount", amonut: "amount", balnce: "balance", balence: "balance",
  transfr: "transfer", tranfer: "transfer", trasnfer: "transfer", acount: "account", accout: "account", acconut: "account", rnet: "rent", petorl: "petrol", petrl: "petrol", diesl: "diesel", feess: "fees", tution: "tuition", tuiton: "tuition", schol: "school", shcool: "school",
  purchse: "purchase", purchace: "purchase", reimbursment: "reimbursement", reimbursemnt: "reimbursement", subscripton: "subscription", subcription: "subscription",
  recipt: "receipt", reciepe: "recipe", bil: "bill", bils: "bills", resturent: "restaurant", travell: "travel", travle: "travel", tarvel: "travel",
};

/** The first word of every sentence gets a capital letter. */
const SENTENCE_END = /[.!?]\s+$/;

export type Correction = { from: string; to: string; start: number; end: number };

function matchCase(original: string, fixed: string) {
  if (original === original.toUpperCase() && original.length > 1) return fixed.toUpperCase();
  if (original[0] === original[0].toUpperCase()) return fixed[0].toUpperCase() + fixed.slice(1);
  return fixed;
}

/**
 * Look at the word just before the caret (after the person typed a space or punctuation)
 * and return the correction to make, if any.
 */
export function correctionBefore(text: string, caret: number, capitaliseSentences: boolean): Correction | null {
  const before = text.slice(0, caret);
  // The character just typed must be a word boundary.
  const boundary = before.slice(-1);
  if (!/[\s.,!?;:)]/.test(boundary)) return null;
  const match = /([A-Za-z']+)[\s.,!?;:)]$/.exec(before);
  if (!match) return null;
  const word = match[1];
  const start = before.length - word.length - 1;
  const lower = word.toLowerCase();
  // Never touch e-mails, links, #tags, @mentions or codes like INV-204.
  const prev = before.slice(Math.max(0, start - 1), start);
  if (prev && /[@#/\-_.:\d]/.test(prev)) return null;
  let fixed = TYPOS[lower];
  if (fixed && fixed !== lower) fixed = lower === "i" || fixed.startsWith("I'") || fixed === "I" ? fixed : matchCase(word, fixed);
  // Capitalise the first word of a sentence in longer text.
  const candidate = fixed ?? word;
  const sentenceStart = capitaliseSentences && (start === 0 || SENTENCE_END.test(before.slice(0, start)) || /\n\s*$/.test(before.slice(0, start)));
  const capitalised = sentenceStart && /^[a-z]/.test(candidate) && candidate.length > 1 ? candidate[0].toUpperCase() + candidate.slice(1) : candidate;
  if (capitalised === word) return null;
  return { from: word, to: capitalised, start, end: start + word.length };
}

/** Correct a whole piece of text at once (used when a field loses focus). */
export function correctAll(text: string): string {
  return text.replace(/(^|[\s(])([A-Za-z']+)(?=[\s.,!?;:)]|$)/g, (all, lead: string, word: string) => {
    const fixed = TYPOS[word.toLowerCase()];
    if (!fixed) return all;
    const out = word.toLowerCase() === "i" || fixed === "I" || fixed.startsWith("I'") ? fixed : matchCase(word, fixed);
    return lead + out;
  });
}
