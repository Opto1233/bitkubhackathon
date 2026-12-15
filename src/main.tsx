import { useState, useRef, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/700.css';
import '@fontsource/barlow/800.css';
import '@fontsource/press-start-2p/400.css';
import './style.css';
import { request, sound } from './client';
import { MineScene } from './Mine';
import { HiddenBlock } from './HiddenBlock';
import { Panels, tabs, short, Icon, Loot, type Panel } from './Panels';
import { bitkubOre, count, items, capacity, region, zones, type Dir, type Result, type Command } from '../shared';

function showingBlock(view?: Result) {
  return !!view?.mine.quiz || view?.drawn !== undefined || !!view?.minedBitkub;
}

const actions: Record<string, string> = {
  survey: 'Solana vein located',
  shield: 'Heat shield active',
  claim: 'Rewards claimed',
  connect: 'Connected',
  logout: 'Disconnected',
  contribute: 'Contribution received',
  acceptOffer: 'Trade complete',
  cancelOffer: 'Offer canceled',
  createOffer: 'Offer posted',
  craft: 'Crafted successfully',
};

// Chrome can synthesize a tap on the Return button that replaces the hint mid-hold.
function preventHintTap(button: HTMLButtonElement | null) {
  if (!button) return;
  const prevent = (event: TouchEvent) => event.preventDefault();
  button.addEventListener('touchstart', prevent, { passive: false });
  return () => button.removeEventListener('touchstart', prevent);
}

function App() {
  const [view, setView] = useState<Result>();
  const [panel, setPanel] = useState<Panel>('Mine');
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const [muted, setMuted] = useState(localStorage.getItem('audio') === 'off');
  const [page, setPage] = useState(0),
    [hash, setHash] = useState('');
  const current = useRef<Result | undefined>(undefined);
  const last = useRef<Dir | null>(null);
  const locked = useRef(false),
    held = useRef<Dir | null>(null);
  const nextDig = useRef(0),
    queue = useRef(false),
    notice = useRef(0);
  const queuedReturn = useRef(false);
  const pageRef = useRef(0);
  function alert(text: string) {
    clearTimeout(notice.current);
    setMessage(text);
    notice.current = window.setTimeout(() => setMessage(''), 3000);
  }
  function update(data: Result, keep = false) {
    if (keep && current.current?.wallet === data.wallet) data.economy = current.current?.economy;
    if (showingBlock(data)) {
      stop();
      queuedReturn.current = false;
      setPanel('Mine');
    }
    current.current = data;
    setView(data);
  }
  function inQuiz() {
    return showingBlock(current.current);
  }
  function move(dir: Dir | null) {
    if (inQuiz()) return;
    if (dir) {
      last.current = dir;
      if (!held.current) queue.current = true;
    }
    held.current = dir;
  }
  function stop() {
    held.current = null;
    queue.current = false;
  }
  async function act(cmd: Command) {
    const digging = cmd.action === 'dig';
    if (!digging) stop();
    if (locked.current) {
      if (cmd.action === 'return') queuedReturn.current = true;
      return;
    }
    locked.current = true;
    const quizAction =
      cmd.action === 'answer' ||
      cmd.action === 'skipQuiz' ||
      cmd.action === 'draw' ||
      cmd.action === 'dismissReview';
    if (quizAction) setMessage('');
    if (!digging) setBusy(true);
    const before = current.current;
    try {
      const data = await request(
        { id: before?.mine.id, seq: before?.mine.seq, page: pageRef.current, ...cmd },
        before,
      );
      if (cmd.page !== undefined) {
        setPage(cmd.page);
        pageRef.current = cmd.page;
      }
      // Honor a return already tapped during the final swing.
      if (queuedReturn.current) delete data.minedBitkub;
      update(data, digging || quizAction || cmd.action === 'survey' || cmd.action === 'shield');
      if (digging && data.mine.quiz) setMessage('');
      const legendary = data.minedBitkub || data.drawn === bitkubOre;
      if (legendary) {
        setMessage('');
        if (!muted) [660, 988, 1320, 1976].forEach((note, i) => sound(note, 0.32, i * 0.09));
      } else if (!muted && data.drawn !== undefined) sound(data.drawn >= 3 ? 1190 : 870, 0.28);
      if (digging) {
        nextDig.current = performance.now() + data.mine.delay;
        if (data.mine.depth === 3 && before?.mine.depth === 2 && (before?.best ?? 0) < 3)
          alert('Return before you overheat. The safe depth changes each run.');
        const gain = data.mine.bag.findIndex((v, i) => v > (before?.mine.bag[i] || 0));
        if (!muted && !legendary) sound(data.mine.result === 'overheated' ? 75 : gain >= 0 ? 540 + gain * 75 : 170);
      } else {
        if (data.hash) setHash(data.hash);
        if (cmd.action === 'logout') setHash('');
        if (cmd.action === 'return' || cmd.action === 'start') {
          setPanel('Mine');
          setMessage('');
        }
        if (actions[cmd.action]) {
          if (!muted) sound(830, 0.18);
          alert(actions[cmd.action]);
        }
      }
      if (data.warning) alert(data.warning);
      if (data.mine.result !== 'mining') stop();
    } catch (err) {
      stop();
      const text = err instanceof Error ? err.message : 'Connection interrupted.';
      alert(text.slice(0, 160));
      if (before) {
        try {
          update(await request({ action: 'state', page: pageRef.current }));
        } catch {
          /* Retry from the current screen. */
        }
      }
    } finally {
      locked.current = false;
      setBusy(false);
      if (queuedReturn.current) {
        queuedReturn.current = false;
        if (!inQuiz() && current.current?.mine.result === 'mining') void act({ action: 'return' });
      }
    }
  }
  function open(tab: Panel) {
    if (busy || inQuiz()) return;
    stop();
    setPanel(tab);
    if (tab !== 'Mine' && tab !== 'How to play' && current.current?.wallet)
      void act({ action: 'state', page: 0 });
  }
  useEffect(() => {
    void act({ action: 'state' });
  }, []);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (inQuiz() || e.repeat) return;
      if (e.key === 'Escape') open('Mine');
      if (panel !== 'Mine') return;
      const map: Record<string, Dir> = {
        arrowleft: 'left',
        a: 'left',
        arrowright: 'right',
        d: 'right',
        arrowdown: 'down',
        s: 'down',
      };
      const dir = map[e.key.toLowerCase()];
      if (dir) {
        e.preventDefault();
        move(e.type === 'keydown' ? dir : null);
      }
      if (
        e.type === 'keydown' &&
        e.key.toLowerCase() === 'r' &&
        current.current?.mine.result === 'mining'
      )
        void act({ action: 'return' });
    }
    const loop = setInterval(() => {
      const m = current.current?.mine;
      if (
        locked.current ||
        inQuiz() ||
        panel !== 'Mine' ||
        m?.result !== 'mining' ||
        performance.now() < nextDig.current
      )
        return;
      const d = held.current || last.current;
      if (d && (held.current || queue.current)) {
        queue.current = false;
        void act({ action: 'dig', dir: d });
      }
    }, 20);
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    window.addEventListener('blur', stop);
    document.addEventListener('visibilitychange', stop);
    return () => {
      clearInterval(loop);
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
      window.removeEventListener('blur', stop);
      document.removeEventListener('visibilitychange', stop);
    };
  }, [panel, muted, busy]);

  if (!view)
    return (
      <div className="loading">
        <Icon name="mine" size={64} />
        <h1>
          DIG <em>DEEP</em>
        </h1>
        {busy ? (
          'Opening mine…'
        ) : (
          <button onClick={() => act({ action: 'state' })}>Retry connection</button>
        )}
        {message}
      </div>
    );
  const { mine: m, wallet, pending } = view;
  const active = m.result === 'mining',
    escaped = m.result === 'escaped';
  const quizOpen = showingBlock(view);
  const size = count(m.bag),
    max = capacity(m.gear);
  const local = view.network === 'Local EVM';
  const target = m.vein;
  const scan = target && target.depth >= m.depth && m.rows[target.depth - m.top]?.[target.x] === 2
    ? { id: 2, below: target.depth - m.depth, x: target.x }
    : m.gear[3]
    ? m.rows
        .slice(m.depth - m.top + 1)
        .flatMap((row, k) => row.map((id, x) => ({ id, x, below: k + 1 })))
        .filter((target) => target.id >= 2)
        .sort((a, b) =>
          Number(b.id === bitkubOre) - Number(a.id === bitkubOre) ||
          b.id - a.id || a.below - b.below || Math.abs(a.x - m.x) - Math.abs(b.x - m.x))[0]
    : undefined;
  return (
    <main>
      <header>
        <div className="brand">
          <Icon name="mine" size={44} />
          <h1>
            DIG <em>DEEP</em>
          </h1>
        </div>
        <div className="tools">
          <button
            title={muted ? 'Enable sound' : 'Mute sound'}
            aria-label={muted ? 'Enable sound' : 'Mute sound'}
            className="square"
            onClick={() => {
              localStorage.setItem('audio', muted ? 'on' : 'off');
              if (muted) sound(670);
              setMuted(!muted);
            }}
          >
            <Icon name={muted ? 'mute' : 'sound'} size={25} />
          </button>
          <button
            title="How to play"
            aria-label="How to play"
            className="square"
            onClick={() => open('How to play')}
          >
            ?
          </button>
          <button className="account" onClick={() => open('Miner')}>
            <Icon name="guest" size={28} />
            {wallet ? (local ? 'Demo' : short(wallet)) : 'Guest'}
          </button>
        </div>
      </header>
      <div className="play" onPointerCancel={stop}>
        <MineScene
          mine={m}
          enabled={active && !quizOpen && panel === 'Mine' && !busy}
          onMove={move}
          onCancel={stop}
        />
        <div className="depth hud">
          <div className="depthValue">
            <span>▼</span> {m.depth} m
          </div>
          <div>{zones[region(m.depth)]}</div>
        </div>
        <button className="capacity hud" aria-label="Open backpack" onClick={() => open('Pack')}>
          <Icon name="pack" size={36} />
          <div>
            <b>
              {active ? size : 0} / {max}
            </b>
            <div className="bar">
              <span style={{ width: (active ? (size / max) * 100 : 0) + '%' }} />
            </div>
          </div>
        </button>
        {active && scan && (
          <div className="scan">
            <Icon name={'item' + scan.id} size={22} />
            {items[scan.id]} · {scan.below ? scan.below + ' m ↓' : 'Here'}{' '}
            {scan.x !== m.x && Math.abs(scan.x - m.x) + (scan.x > m.x ? ' →' : ' ←')}
          </div>
        )}
        {active && panel === 'Mine' && (
          <div
            className="bottom"
            onPointerDown={(event) => {
              if (m.seq || !event.isPrimary || event.button !== 0) return;
              // The hint disappears after the first swing. Keep the hold on its stable parent.
              event.currentTarget.setPointerCapture(event.pointerId);
              move('down');
            }}
            onLostPointerCapture={() => move(null)}
            onContextMenu={(event) => event.preventDefault()}
          >
            {!m.seq ? (
              <button
                ref={preventHintTap}
                className="hint"
                onClick={(event) => {
                  if (event.detail === 0) void act({ action: 'dig', dir: 'down' });
                }}
              >
                <Icon name="mine" size={24} />
                Tap or hold a block to dig
              </button>
            ) : (
              <>
                <div className="recent">
                  {m.bag.map(
                    (n, i) =>
                      n > 0 && (
                        <span key={i} title={items[i]}>
                          <Icon name={'item' + i} size={25} />
                          {n}
                        </span>
                      ),
                  )}
                </div>
                <button className="gold return" onClick={() => act({ action: 'return' })}>
                  <Icon name="arrow" size={21} />
                  Return to surface
                </button>
              </>
            )}
          </div>
        )}
      </div>
      <nav>
        {tabs.map((tab) => (
          <button key={tab} className={panel === tab ? 'selected' : ''} onClick={() => open(tab)}>
            <Icon name={tab.toLowerCase()} size={33} />
            {tab}
            {tab === 'Pack' && count(pending) > 0 && <i />}
          </button>
        ))}
      </nav>
      {panel !== 'Mine' && (
        <div className="shade" onClick={() => open('Mine')}>
          <article role="dialog" aria-label={panel} onClick={(e) => e.stopPropagation()}>
            <div className="title">
              <Icon name={panel === 'Miner' ? 'guest' : panel.toLowerCase()} size={36} />
              <h2>{panel}</h2>
              <button className="square" aria-label="Close" onClick={() => open('Mine')}>
                ×
              </button>
            </div>
            {panel !== 'How to play' && (
              <div className="network">
                {view.network === 'Offline' ? 'Guest save · KUB disconnected' : view.network}
                {wallet ? ' · ' + short(wallet) : ''}
              </div>
            )}
            <fieldset disabled={busy}>
              <Panels
                tab={panel}
                view={view}
                act={act}
                open={open}
                hash={hash}
                page={page}
                flip={(n) => act({ action: 'state', page: n })}
              />
            </fieldset>
          </article>
        </div>
      )}
      {!active && panel === 'Mine' && (
        <div className="shade ending">
          <article role="dialog" aria-label="Expedition summary">
            <Icon name={escaped ? 'pack' : 'guest'} size={66} />
            <h2>{escaped ? 'Back at camp' : 'Overheated!'}</h2>
            <p>
              {m.depth} m reached · Best {view.best} m
            </p>
            <h3>{escaped ? 'Loot secured' : 'Backpack lost'}</h3>
            <Loot bag={m.bag} />
            {!escaped && <p>Your secured ore and gear are safe.</p>}
            <button disabled={busy} className="gold" onClick={() => act({ action: 'start' })}>
              New expedition
            </button>
            <button onClick={() => open('Pack')}>
              {count(pending) && view.network !== 'Offline' ? 'View & claim loot' : 'Open pack'}
            </button>
          </article>
        </div>
      )}
      {quizOpen && (
        <HiddenBlock
          quiz={m.quiz}
          depth={m.depth}
          drawn={view.drawn}
          minedBitkub={view.minedBitkub}
          error={message}
          busy={busy}
          act={act}
          resume={() => update({ ...view, drawn: undefined, minedBitkub: undefined })}
        />
      )}
      {!quizOpen && (message || busy) && (
        <div className="toast" role="status">
          {busy ? 'Working…' : message}
        </div>
      )}
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
