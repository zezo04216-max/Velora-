import React, { useEffect, useRef, useState } from 'react';

type Track = { id: string; title: string; credit: string; src: string; sp?: string };

const TRACKS: Track[] = [
  { id: 'suit', title: 'ميوزك 1', credit: '', src: '/audio/velora-theme.mp3' },
  { id: 'sp-mush', title: 'هتخرب هتولع مشاغبين', credit: 'Spotify', src: '', sp: '0fmVkJesy2oKRqt97Ub8jo' },
  { id: 'sp-asily', title: 'وأخيراً', credit: 'Spotify', src: '', sp: '7AO6kqczRPDNo413Vru343' },
  { id: 'sp-hanwalaa', title: 'مهرجان هنولع', credit: 'Spotify', src: '', sp: '3mDohYeyfn5Ilmk6p7jCti' },
  { id: 'sp-farha', title: 'الفرحة فرحتنا', credit: 'Spotify', src: '', sp: '1vwTWLElYkCftcMNnTmfnE' },
  { id: 'sp-leila', title: 'ليلة', credit: 'Spotify', src: '', sp: '5qmIfM0a0qvbzUP8le9XUf' },
  { id: 'sp-3mrs', title: 'انا شفت معاه الهنا', credit: 'Spotify', src: '', sp: '3mrSKd7lc7bTZH9hfKcqVs' },
  { id: 'sp-33rx', title: 'البدلة والفستان', credit: 'Spotify', src: '', sp: '33rX9JMPuR0drLx9LI3gOA' },
  { id: 'sp-2rc9', title: 'El Hazz', credit: 'Spotify', src: '', sp: '2rc9bqGbOob4s0wcPUWK6b' },
  { id: 'sp-2r3p', title: 'Kaffa', credit: 'Spotify', src: '', sp: '2r3PV6gzE2FK4fqVN1Fchu' },
];

/* eslint-disable @typescript-eslint/no-explicit-any */
let apiPromise: Promise<any> | null = null;
function loadSpotifyApi(): Promise<any> {
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve) => {
    (window as any).onSpotifyIframeApiReady = (api: any) => resolve(api);
    const s = document.createElement('script');
    s.src = 'https://open.spotify.com/embed/iframe-api/v1';
    s.async = true;
    document.body.appendChild(s);
  });
  return apiPromise;
}

/** Off until the visitor taps. Nothing loads until the list is first opened; each song starts on its row tap. */
export function SiteMusicButton() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ctrlRef = useRef<any>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const pendingRef = useRef<string | null>(null);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const currentRef = useRef<string | null>(null);
  const pickRef = useRef<(t: Track) => void>(() => {});
  const lastEndRef = useRef(0);
  const playNext = () => {
    const now = Date.now();
    if (now - lastEndRef.current < 3000) return;
    lastEndRef.current = now;
    const i = TRACKS.findIndex((t) => t.id === currentRef.current);
    pickRef.current(TRACKS[(i + 1) % TRACKS.length]);
  };

  useEffect(() => () => { audioRef.current?.pause(); try { ctrlRef.current?.destroy?.(); } catch { /* ignore */ } }, []);

  const ensureController = () => {
    if (ctrlRef.current || !hostRef.current) return;
    loadSpotifyApi().then((api) => {
      if (ctrlRef.current || !hostRef.current) return;
      const el = document.createElement('div');
      hostRef.current.appendChild(el);
      api.createController(el, { uri: `spotify:track:${TRACKS.find((t) => t.sp)!.sp}`, width: 300, height: 152 }, (c: any) => {
        ctrlRef.current = c;
        c.addListener('playback_update', (e: any) => {
          const d = e?.data;
          if (d && pendingRef.current === null) {
            setPlaying(!d.isPaused);
            if (d.isPaused && d.duration > 0 && d.position >= d.duration - 400) playNext();
          }
        });
        c.addListener('ready', () => {
          const p = pendingRef.current;
          if (p) { pendingRef.current = null; c.loadUri(p); c.play(); setPlaying(true); }
        });
        const p = pendingRef.current;
        if (p) { pendingRef.current = null; c.loadUri(p); c.play(); setPlaying(true); }
      });
    });
  };

  const toggleOpen = () => {
    setOpen((v) => !v);
    ensureController();
  };

  const pick = (t: Track) => {
    if (t.sp) {
      audioRef.current?.pause();
      const uri = `spotify:track:${t.sp}`;
      const c = ctrlRef.current;
      if (current === t.id && c) { c.togglePlay(); setPlaying((p) => !p); return; }
      setCurrent(t.id); currentRef.current = t.id;
      if (c) { c.loadUri(uri); c.play(); setPlaying(true); }
      else { pendingRef.current = uri; ensureController(); }
      return;
    }
    try { ctrlRef.current?.pause(); } catch { /* ignore */ }
    pendingRef.current = null;
    if (!audioRef.current) {
      const a = new Audio();
      a.loop = false;
      a.addEventListener('ended', () => playNext());
      a.volume = 0.35;
      a.preload = 'none';
      audioRef.current = a;
    }
    const a = audioRef.current;
    if (current === t.id) {
      if (a.paused) a.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
      else { a.pause(); setPlaying(false); }
      return;
    }
    a.src = t.src;
    setCurrent(t.id); currentRef.current = t.id;
    a.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  };

  pickRef.current = pick;

  const stop = () => {
    audioRef.current?.pause();
    try { ctrlRef.current?.pause(); } catch { /* ignore */ }
    pendingRef.current = null;
    setPlaying(false);
  };

  return (
    <div dir="rtl" style={{ position: 'fixed', left: 14, bottom: 88, zIndex: 40 }}>
      <style>{'@keyframes vmpulse{0%{box-shadow:0 0 0 0 rgba(233,201,126,.6)}100%{box-shadow:0 0 0 14px rgba(233,201,126,0)}}'}</style>
      {/* Spotify player stays mounted off-screen so playback continues when the list is closed. */}
      <div ref={hostRef} aria-hidden style={{ position: 'fixed', left: -2000, top: 0, width: 300, height: 152, opacity: 0.01, pointerEvents: 'none' }} />
      {open && (
        <div
          style={{
            position: 'absolute', bottom: 56, left: 0, width: 248, borderRadius: 16, padding: 8,
            background: 'rgba(32,14,50,.96)', border: '1.5px solid #C5A25D', boxShadow: '0 10px 30px rgba(0,0,0,.5)',
            backdropFilter: 'blur(8px)', maxHeight: '55vh', overflowY: 'auto',
          }}
        >
          <div style={{ color: '#E9C97E', fontWeight: 700, fontSize: 14, padding: '6px 10px 8px' }}>اختار الأغنية</div>
          {TRACKS.map((t) => {
            const active = current === t.id && playing;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => pick(t)}
                style={{
                  display: 'flex', width: '100%', alignItems: 'center', gap: 10, textAlign: 'right', cursor: 'pointer',
                  padding: '9px 10px', borderRadius: 10, border: 'none', color: '#fff',
                  background: active ? 'rgba(197,162,93,.22)' : 'transparent',
                }}
              >
                <span style={{ color: '#E9C97E', fontSize: 16, width: 18 }}>{active ? '❚❚' : '▶'}</span>
                <span style={{ flex: 1 }}>
                  <span style={{ display: 'block', fontSize: 14, fontWeight: 600 }}>{t.title}</span>
                  {t.credit && <span style={{ display: 'block', fontSize: 10, color: '#BBA6C9', direction: 'ltr', textAlign: 'right' }}>{t.credit}</span>}
                </span>
              </button>
            );
          })}
          {playing && (
            <button type="button" onClick={stop} style={{ width: '100%', marginTop: 4, padding: '8px', borderRadius: 10, border: '1px solid rgba(197,162,93,.5)', background: 'transparent', color: '#E9C97E', cursor: 'pointer', fontSize: 13 }}>
              إيقاف الموسيقى
            </button>
          )}
        </div>
      )}
      <button
        type="button"
        onClick={toggleOpen}
        aria-label="موسيقى"
        aria-expanded={open}
        style={{
          width: 46, height: 46, borderRadius: '50%', border: '1.5px solid #C5A25D', background: 'rgba(42,18,64,.85)', color: '#E9C97E',
          display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 6px 18px rgba(0,0,0,.4)', backdropFilter: 'blur(6px)',
          animation: playing ? 'vmpulse 1.6s ease-out infinite' : undefined,
        }}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" />
        </svg>
      </button>
    </div>
  );
}
