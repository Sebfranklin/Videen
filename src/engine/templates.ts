// Starter templates: one tap on the Projects hub creates a ready-to-edit
// project (card tracks + captions), in the spirit of template-first editors.
// Everything here is ordinary project data — users can then edit, copy its
// JSON, or hand it to the AI like any other project.

import { emptyProject } from './renderer';
import type { CardConfig, Project, Track } from '../types/studio';

export interface VideoTemplate {
  id: string;
  name: string;
  blurb: string;
  category: string;
  build: () => Project;
}

let seq = 0;
const tid = () => `t_tpl_${Date.now().toString(36)}_${seq++}`;

function cardTrack(partial: Partial<CardConfig> & { label: string; duration?: number }): Track {
  const { label, duration = 2.6, ...card } = partial;
  return {
    id: tid(),
    type: 'card',
    label,
    duration,
    fit: 'cover',
    look: 'none',
    brightness: 0,
    contrast: 0,
    card: {
      headline: 'YOUR HEADLINE\nGOES HERE',
      subtext: 'Customize text & colors',
      badge: 'NEW',
      bg1: '#070B19',
      bg2: '#143296',
      accent: '#EF4444',
      textColor: '#FFFFFF',
      layout: 'center',
      ...card,
    },
    anim: { ease: 'easeOut', from: { scale: 0.92 }, to: { scale: 1 } } as Track['anim'],
    transition: { type: 'fade', sec: 0.25 },
    fx: [],
  };
}

export const VIDEO_TEMPLATES: VideoTemplate[] = [
  {
    id: 'promo',
    name: 'Product Promo',
    blurb: 'Hook, payoff, call to action — 3 beats in ~8 seconds.',
    category: 'Promo',
    build: () => {
      const p = emptyProject();
      p.meta.title = 'Product Promo';
      p.tracks = [
        cardTrack({ label: 'Hook', headline: 'STOP\nSCROLLING', subtext: 'Your first 2 seconds decide everything', badge: 'NEW', bg1: '#0B0614', bg2: '#4C1D95', accent: '#F59E0B', duration: 2.2 }),
        cardTrack({ label: 'Payoff', headline: 'MADE FOR\nYOU', subtext: 'Edit the words, colors and badge to match', badge: '★', bg1: '#07131F', bg2: '#0E7490', accent: '#22C55E', layout: 'bold', duration: 2.8 }),
        cardTrack({ label: 'Call to action', headline: 'TRY IT\nTODAY', subtext: 'Tap a button, send a message, visit the link', badge: 'GO', bg1: '#140B07', bg2: '#9A3412', accent: '#FACC15', duration: 2.4 }),
      ];
      return p;
    },
  },
  {
    id: 'captions',
    name: 'Caption-Led Short',
    blurb: 'One calm scene with word-timed captions you replace with your script.',
    category: 'Social',
    build: () => {
      const p = emptyProject();
      p.meta.title = 'Caption-Led Short';
      p.tracks = [
        cardTrack({ label: 'Scene', headline: 'SAY IT\nCLEARLY', subtext: 'Type your lines in the Subtitle tab', badge: 'CC', bg1: '#0A0F1E', bg2: '#1E3A8A', accent: '#38BDF8', layout: 'visual', duration: 6 }),
      ];
      p.captions.items = [
        { id: 'cap_1', text: 'This is where your first line goes', start: 0, end: 2 },
        { id: 'cap_2', text: 'Keep each line short and punchy', start: 2.1, end: 4 },
        { id: 'cap_3', text: 'Then press Auto-Transcribe if you record voice', start: 4.1, end: 6 },
      ];
      p.captions.style.preset = 'karaoke';
      return p;
    },
  },
  {
    id: 'quote',
    name: 'Quote Card',
    blurb: 'A single big quote with attribution — great for testimonials.',
    category: 'Social',
    build: () => {
      const p = emptyProject();
      p.meta.title = 'Quote Card';
      p.tracks = [
        cardTrack({
          label: 'Quote',
          headline: '“The best\nthing we did\nthis year.”',
          subtext: '— Happy Customer, Company',
          badge: '“',
          bg1: '#111827',
          bg2: '#374151',
          accent: '#FBBF24',
          layout: 'editorial',
          duration: 4,
        }),
      ];
      return p;
    },
  },
  {
    id: 'countdown',
    name: 'Countdown',
    blurb: 'Three quick beats building to the reveal.',
    category: 'Promo',
    build: () => {
      const p = emptyProject();
      p.meta.title = 'Countdown';
      const beats: Array<[string, string]> = [
        ['3', '#0F172A'],
        ['2', '#172554'],
        ['1', '#1E3A8A'],
      ];
      p.tracks = beats.map(([n, bg], i) =>
        cardTrack({
          label: `Beat ${n}`,
          headline: n,
          subtext: i === 2 ? 'Here we go…' : '',
          badge: '',
          bg1: bg,
          bg2: '#2563EB',
          accent: '#FACC15',
          layout: 'bold',
          duration: 1.1,
        })
      );
      p.tracks.push(
        cardTrack({ label: 'Reveal', headline: 'IT’S\nLIVE', subtext: 'Replace with your announcement', badge: 'NEW', bg1: '#052E16', bg2: '#16A34A', accent: '#FACC15', duration: 2.6 })
      );
      return p;
    },
  },
  {
    id: 'announcement',
    name: 'Announcement',
    blurb: 'Badge, headline, detail — the classic launch card.',
    category: 'Business',
    build: () => {
      const p = emptyProject();
      p.meta.title = 'Announcement';
      p.tracks = [
        cardTrack({
          label: 'Announcement',
          headline: 'WE’RE\nOPEN',
          subtext: 'Mon–Sat · 9am–8pm · Visit us today',
          badge: 'NEW',
          bg1: '#0B1120',
          bg2: '#155E75',
          accent: '#F97316',
          duration: 3.2,
        }),
      ];
      return p;
    },
  },
  {
    id: 'two-beat',
    name: 'Two-Beat Story',
    blurb: 'Problem → solution in two cards with a clean cut.',
    category: 'Business',
    build: () => {
      const p = emptyProject();
      p.meta.title = 'Two-Beat Story';
      const a = cardTrack({ label: 'Problem', headline: 'SLOW.\nMESSY.\nSTRESSFUL.', subtext: 'Sound familiar?', badge: 'BEFORE', bg1: '#1F0A0A', bg2: '#7F1D1D', accent: '#F87171', layout: 'editorial', duration: 2.4 });
      const b = cardTrack({ label: 'Solution', headline: 'FAST.\nCLEAN.\nCALM.', subtext: 'That’s the fix — swap in your words', badge: 'AFTER', bg1: '#052E16', bg2: '#166534', accent: '#4ADE80', layout: 'editorial', duration: 2.8 });
      b.transition = { type: 'flash', sec: 0.3 };
      p.tracks = [a, b];
      return p;
    },
  },
];

export function templateById(id: string): VideoTemplate | undefined {
  return VIDEO_TEMPLATES.find((t) => t.id === id);
}

export interface TemplatePreview {
  track: Track;
  beats: Array<{ text: string; duration: number }>;
  duration: number;
}

export function getTemplatePreview(template: VideoTemplate): TemplatePreview {
  const tracks = template.build().tracks;
  const cardTracks = tracks.filter((track) => track.type === 'card' && track.card);
  const first = cardTracks[0] ?? tracks[0];
  return {
    track: first,
    beats: cardTracks.map((track) => ({
      text: track.card?.headline.replace(/\s+/g, ' ').trim() || track.label,
      duration: track.duration ?? 0,
    })),
    duration: tracks.reduce((total, track) => total + (track.duration ?? 0), 0),
  };
}
