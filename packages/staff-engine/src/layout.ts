/**
 * File and folder names of the /staff layout. These are structural names,
 * not football content; the content itself lives in the files.
 */
export const SHARED_DIR = "_gedeeld";
export const ROLE_TEMPLATE_FILE = "rol-sjabloon.md";

export const ROLE_FILES = {
  description: "rol.md",
  instructions: "instructies.md",
  outputSchema: "output-schema.json",
} as const;

export const ROLE_DIRS = {
  references: "referentie",
  examples: "voorbeelden",
  tests: "tests",
} as const;

/** Optional extra tasks of a role: <rol>/taken/<taak-id>/{instructies.md, output-schema.json, voorbeelden/}. */
export const ROLE_TASKS_DIR = "taken";
export const DEFAULT_TASK = "default";

/** Role ids are English kebab-case and equal to the folder name. */
export const ROLE_ID_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

/** Structured shared content in _gedeeld (JSON), loaded and validated by the engine. */
export const SHARED_FILES = {
  positions: "posities.json",
  formations: "formaties.json",
  vision: "visieprofiel.json",
  clubDna: "clubdna.json",
  matchDays: "wedstrijddagen.json",
  periodization: "periodisering.json",
  tests: "testen.json",
  meeting: "staffkamer.json",
  taskRouting: "taakroutering.json",
  quality: "kwaliteit.json",
  evaluation: "evaluatie.json",
} as const;

/** Markdown files in _gedeeld that the prompt builder uses. */
export const SHARED_TEXT_FILES = {
  agreements: "afspraken.md",
  visionAgreements: "visie-hoofdcoach.md",
  systemTemplate: "opdracht-systeem.md",
  userTemplate: "opdracht-gebruiker.md",
  conversationSystemTemplate: "gesprek-systeem.md",
  conversationUserTemplate: "gesprek-gebruiker.md",
  collaborationSystemTemplate: "samenwerking-systeem.md",
  collaborationUserTemplate: "samenwerking-gebruiker.md",
  meetingSystemTemplate: "staffkamer-systeem.md",
  meetingUserTemplate: "staffkamer-gebruiker.md",
  qualitySystemTemplate: "kwaliteit-systeem.md",
  qualityUserTemplate: "kwaliteit-gebruiker.md",
  outputFormatTemplate: "antwoordformaat.md",
  repairTemplate: "antwoord-herstel.md",
} as const;

/** The conversation with a role (Staff Room): task taken/gesprek of every role. */
export const CONVERSATION_TASK = "gesprek";

/** A joint task of several roles: task taken/samenwerking of every role. */
export const COLLABORATION_TASK = "samenwerking";

/** A turn of a role in the staff meeting (Staff Room group chat): task taken/staffkamer. */
export const MEETING_TASK = "staffkamer";

/** The quality check of a week proposal (Training Quality Engine): task taken/kwaliteitscontrole. */
export const QUALITY_TASK = "kwaliteitscontrole";
