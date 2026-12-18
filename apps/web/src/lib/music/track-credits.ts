import type {
  CreatorRefDto,
  TrackCreditDto,
} from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import type { TrackCreditRole } from "@loomkeep/shared/contracts";

export interface CreditRow {
  label: string;
  artists: CreatorRefDto[];
}

export interface CreditSection {
  title: string;
  rows: CreditRow[];
}

const SECTIONS: { title: () => string; roles: TrackCreditRole[] }[] = [
  {
    title: m.music_credits_production,
    roles: ["PRODUCER", "CO_PRODUCER", "ARRANGER", "REMIXER"],
  },
  { title: m.music_credits_vocals, roles: ["VOCALS"] },
  {
    title: m.music_credits_musicians,
    roles: ["INSTRUMENT", "PERFORMER", "PROGRAMMING", "CONDUCTOR"],
  },
  {
    title: m.music_credits_engineering,
    roles: ["RECORDING", "MIX", "ENGINEER", "MASTERING"],
  },
];

const ROLE_LABELS: Record<TrackCreditRole, () => string> = {
  PRODUCER: m.music_credit_producer,
  CO_PRODUCER: m.music_credit_co_producer,
  ARRANGER: m.music_credit_arranger,
  REMIXER: m.music_credit_remixer,
  VOCALS: m.music_credit_vocals,
  INSTRUMENT: m.music_credit_instruments,
  PERFORMER: m.music_credit_performer,
  PROGRAMMING: m.music_credit_programming,
  CONDUCTOR: m.music_credit_conductor,
  RECORDING: m.music_credit_recording,
  MIX: m.music_credit_mix,
  ENGINEER: m.music_credit_engineer,
  MASTERING: m.music_credit_mastering,
};

// Any other kind of vocals reads as plain "Vocals".
const VOCAL_LABELS: Record<string, () => string> = {
  "lead vocals": m.music_credit_lead_vocals,
  "background vocals": m.music_credit_background_vocals,
  "spoken vocals": m.music_credit_spoken_vocals,
};

// MusicBrainz names hundreds of instruments, in English: the common ones are
// translated, the rest shown as MusicBrainz names them.
const INSTRUMENT_LABELS: Record<string, () => string> = {
  guitar: m.music_instrument_guitar,
  "electric guitar": m.music_instrument_electric_guitar,
  "acoustic guitar": m.music_instrument_acoustic_guitar,
  "bass guitar": m.music_instrument_bass_guitar,
  "electric bass guitar": m.music_instrument_bass_guitar,
  "double bass": m.music_instrument_double_bass,
  "drums (drum set)": m.music_instrument_drums,
  drums: m.music_instrument_drums,
  percussion: m.music_instrument_percussion,
  keyboard: m.music_instrument_keyboard,
  synthesizer: m.music_instrument_synthesizer,
  piano: m.music_instrument_piano,
  organ: m.music_instrument_organ,
  strings: m.music_instrument_strings,
  violin: m.music_instrument_violin,
  cello: m.music_instrument_cello,
  saxophone: m.music_instrument_saxophone,
  trumpet: m.music_instrument_trumpet,
};

function labelOf({ role, detail }: TrackCreditDto): string {
  if (detail && role === "VOCALS" && VOCAL_LABELS[detail]) {
    return VOCAL_LABELS[detail]();
  }

  if (detail && role === "INSTRUMENT") {
    const label = INSTRUMENT_LABELS[detail];
    return label ? label() : detail[0].toUpperCase() + detail.slice(1);
  }

  return ROLE_LABELS[role]();
}

/**
 * A track's credits as the album page lists them: by section, one row per
 * label, artists merged where two credits read the same ("Vocals" for
 * choir and baritone vocals).
 */
export function creditSections(credits: TrackCreditDto[]): CreditSection[] {
  return SECTIONS.flatMap(({ title, roles }) => {
    const rows = new Map<string, CreatorRefDto[]>();
    const inSection = credits
      .filter((credit) => roles.includes(credit.role))
      .sort((a, b) => roles.indexOf(a.role) - roles.indexOf(b.role));

    for (const credit of inSection) {
      const label = labelOf(credit);
      const artists = rows.get(label) ?? [];

      for (const artist of credit.artists) {
        if (!artists.some((a) => a.id === artist.id)) artists.push(artist);
      }

      rows.set(label, artists);
    }

    return rows.size > 0
      ? [
          {
            title: title(),
            rows: [...rows].map(([label, artists]) => ({ label, artists })),
          },
        ]
      : [];
  });
}
