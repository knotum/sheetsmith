/**
 * What `sheetsmith new` writes: a worksheet per language with ordinary classroom content, and the smallest config
 * (docs/specs/authoring.md). The starter holds no formula and no figure, so it needs only a theme's body font and
 * renders with any theme of an existing content root. It names no author and no licence: both are the user's to add.
 */
import { toolVersion } from "../version.ts";

/** The languages with a starter. */
export const starterLanguages = ["en", "de"] as const;
export type StarterLanguage = (typeof starterLanguages)[number];

interface Starter {
  readonly comment: string;
  readonly title: string;
  readonly topic: string;
  /** Everything after the metadata. */
  readonly content: string;
}

const STARTERS: Readonly<Record<StarterLanguage, Starter>> = {
  en: {
    comment: `# A sample to edit: replace the text, the level and the exercises with your own.
# Student copies leave out every solution and result, and the "correct" marks.
# Ids are stable names: keep them when you reword an exercise.`,
    title: "Planning a class trip",
    topic: "Everyday calculations",
    content: `level: { from: 5 }
lead: |
  A class visits the science museum. Use the details below to plan the day.
given:
  - { label: Class, value: 24 students }
  - { label: Ticket, value: 4 euros per student }
  - { label: Train, value: 'leaves at 8:40, arrives at 9:25' }
problems:
  - id: museum
    title: At the museum
    items:
      - part:
          id: tickets
          prompt: |
            Calculate the total price of the tickets for the whole class.
          work: { squares: 30mm, label: 'Working:' }
          solution: |
            Every student needs a ticket: 24 × 4 euros = 96 euros.
          result: The tickets cost 96 euros.
      - part:
          id: groups
          prompt: |
            A guided tour takes at most 10 students. How many tours does the class need? Give a reason.
          work: { lines: 3 }
          solution: |
            Two tours have room for only 20 students. The other 4 students need one more tour.
          result: The class needs 3 tours.
  - id: journey
    title: The journey
    items:
      - part:
          id: duration
          prompt: |
            How many minutes does the train journey take?
          work: { lines: 2 }
          solution: |
            It is 20 minutes from 8:40 to 9:00 and another 25 minutes to 9:25.
          result: The journey takes 45 minutes.
      - part:
          id: meeting
          prompt: |
            The class meets 15 minutes before the train leaves. When is that? Tick **exactly one** answer.
          work:
            choices:
              - text: at 8:15
              - text: at 8:25
                correct: true
              - text: at 8:55
            columns: 3
          solution: |
            Count back 15 minutes from 8:40.
`,
  },
  de: {
    comment: `# Ein Beispiel zum Anpassen: Ersetze Texte, Klassenstufe und Aufgaben durch deine eigenen.
# Schülerfassungen enthalten keine Lösungen, keine Ergebnisse und keine "correct"-Markierungen.
# Ids sind feste Namen: Behalte sie, wenn du eine Aufgabe umformulierst.`,
    title: "Wir planen einen Klassenausflug",
    topic: "Rechnen im Alltag",
    content: `level: { from: 5 }
lead: |
  Eine Klasse besucht das Technikmuseum. Plane den Tag mit den folgenden Angaben.
given:
  - { label: Klasse, value: 24 Kinder }
  - { label: Eintritt, value: 4 Euro pro Kind }
  - { label: Zug, value: 'Abfahrt 8:40 Uhr, Ankunft 9:25 Uhr' }
problems:
  - id: museum
    title: Im Museum
    items:
      - part:
          id: tickets
          prompt: |
            Berechne den gesamten Eintrittspreis für die Klasse.
          work: { squares: 30mm, label: 'Rechnung:' }
          solution: |
            Jedes Kind braucht eine Karte: 24 × 4 Euro = 96 Euro.
          result: Der Eintritt kostet 96 Euro.
      - part:
          id: groups
          prompt: |
            An einer Führung können höchstens 10 Kinder teilnehmen. Wie viele Führungen braucht die Klasse?
            Begründe deine Antwort.
          work: { lines: 3 }
          solution: |
            Zwei Führungen reichen nur für 20 Kinder. Die übrigen 4 Kinder brauchen eine weitere Führung.
          result: Die Klasse braucht 3 Führungen.
  - id: journey
    title: Die Zugfahrt
    items:
      - part:
          id: duration
          prompt: |
            Wie viele Minuten dauert die Zugfahrt?
          work: { lines: 2 }
          solution: |
            Von 8:40 Uhr bis 9:00 Uhr sind es 20 Minuten, bis 9:25 Uhr noch einmal 25 Minuten.
          result: Die Fahrt dauert 45 Minuten.
      - part:
          id: meeting
          prompt: |
            Die Klasse trifft sich 15 Minuten vor der Abfahrt. Wann ist das? Kreuze **genau eine** Antwort an.
          work:
            choices:
              - text: um 8:15 Uhr
              - text: um 8:25 Uhr
                correct: true
              - text: um 8:55 Uhr
            columns: 3
          solution: |
            Rechne von 8:40 Uhr aus 15 Minuten zurück.
`,
  },
};

/** The source of a new `document.yaml`. `lang` is a tag of the language `language`, such as `de-CH` of `de`. */
export function documentSource(options: {
  readonly subject: string;
  readonly language: StarterLanguage;
  readonly lang: string;
  readonly title: string | undefined;
}): string {
  const { comment, title, topic, content } = STARTERS[options.language];
  return `${comment}
schema: 1
kind: worksheet
lang: ${options.lang}
title: ${yamlString(options.title ?? title)}
subject: ${yamlString(options.subject)}
topic: ${topic}
${content}`;
}

/** The source of a new `sheetsmith.config.yaml` in the language `lang`, with the one subject `subject` of `subjects`. */
export const configSource = (
  subject: string,
  lang: string,
  subjects: Readonly<Record<string, Readonly<Record<string, string>>>>,
): string => `# The settings of every worksheet in this folder. A new subject gets a line under subjects.
tool: ${toolVersion}
lang: ${lang}
subjects:
  ${subjectEntry(subject, subjects[subject] ?? {})}
`;

/** The names of common subject keys, so that a sheet in the other language has its subject's name too. */
const SUBJECT_NAMES: Readonly<Record<string, Record<StarterLanguage, string>>> =
  {
    art: { en: "Art", de: "Kunst" },
    biology: { en: "Biology", de: "Biologie" },
    chemistry: { en: "Chemistry", de: "Chemie" },
    "computer-science": { en: "Computer science", de: "Informatik" },
    english: { en: "English", de: "Englisch" },
    geography: { en: "Geography", de: "Geografie" },
    german: { en: "German", de: "Deutsch" },
    history: { en: "History", de: "Geschichte" },
    maths: { en: "Maths", de: "Mathematik" },
    music: { en: "Music", de: "Musik" },
    physics: { en: "Physics", de: "Physik" },
  };

/** The names of `subject`: the known ones, else its key as words ("social-studies": "Social studies"). */
export function subjectNames(
  subject: string,
  language: StarterLanguage,
): Readonly<Record<string, string>> {
  if (Object.hasOwn(SUBJECT_NAMES, subject))
    return SUBJECT_NAMES[subject] ?? {};
  const words = subject.replaceAll("-", " ");
  return { [language]: words.charAt(0).toUpperCase() + words.slice(1) };
}

/** A line of the config's `subjects`: `maths: { en: Maths, de: Mathematik }`. */
export const subjectEntry = (
  subject: string,
  names: Readonly<Record<string, string>>,
): string =>
  `${yamlString(subject)}: { ${Object.entries(names)
    .map(([lang, name]) => `${lang}: ${yamlString(name)}`)
    .join(", ")} }`;

/** `text`, which holds no line break, as a YAML string: plain when no reader could take it for anything else. */
const yamlString = (text: string): string =>
  /^[A-Za-z][A-Za-z0-9-]*(?: [A-Za-z0-9-]+)*$/.test(text) &&
  !/^(?:true|false|null|yes|no|on|off|y|n)$/i.test(text)
    ? text
    : `'${text.replaceAll("'", "''")}'`;
