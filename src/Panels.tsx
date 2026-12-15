import { useState } from 'react';
import { icon } from './art';
import {
  solanaClock, kubUsdt, shieldMeters,
  bitkubChance,
  bitkubHeatBonus,
  bitkubOre,
  items,
  colors,
  equipment,
  effects,
  recipe,
  count,
  cityGoals,
  maxLevels,
  type Command,
  type Result,
} from '../shared';
export const tabs = ['Mine', 'Pack', 'Forge', 'Market', 'City'] as const;
export type Panel = (typeof tabs)[number] | 'How to play' | 'Miner';
export const short = (a: string) => a.slice(0, 6) + '…' + a.slice(-4);
export function Icon({ name, size = 30 }: { name: string; size?: number }) {
  return <img width={size} height={size} draggable={false} src={icon(name)} alt="" />;
}
export function Material({ id, n }: { id: number; n: number }) {
  return (
    <span className="material" style={{ color: colors[id] }}>
      <Icon name={'item' + id} size={24} />
      {n} {items[id]}
    </span>
  );
}
export function Loot({ bag }: { bag: number[] }) {
  return (
    <div className="loot">
      {count(bag) ? bag.map((qty, i) => qty > 0 && <Material key={i} id={i} n={qty} />) : <p>Empty</p>}
    </div>
  );
}
interface PanelProps {
  tab: Panel;
  view: Result;
  act: (command: Command) => void;
  open: (panel: Panel) => void;
  page: number;
  flip: (page: number) => void;
  hash: string;
}
export function Panels({ tab, view, act, open, page, flip, hash }: PanelProps) {
  const { wallet, network, pending, mine, economy, best } = view;
  const local = network === 'Local EVM';
  const [give, setGive] = useState(0),
    [want, setWant] = useState(1);
  const [amount, setAmount] = useState('1'),
    [price, setPrice] = useState('1');
  const linked = wallet && economy;
  const owned = economy?.owned || [];
  const city = economy?.city || [];
  const built = cityGoals.every((goal, i) => city[i] >= goal);
  const connect = network === 'Offline' ? (
    <div className="connect">
      <p>Keep mining as a guest. Your ore is saved for this browser. Wallet claims, trades and crafting are unavailable until KUB is connected.</p>
    </div>
  ) : (
    <div className="connect">
      <p>
        {local
          ? 'Try claiming, trading and crafting on the local simulator. Each browser profile gets its own test account.'
          : 'Link a wallet to claim secured loot, trade and craft.'}
      </p>
      <button className="gold" onClick={() => act({ action: 'connect' })}>
        {local ? 'Connect demo account' : 'Connect wallet'}
      </button>
    </div>
  );
  const claim = count(pending) > 0 && (
    <section>
      <h3>{network === 'Offline' ? 'Secured ore and parts' : 'Ready to claim'}</h3>
      <Loot bag={pending} />
      {wallet && (
        <button className="gold" onClick={() => act({ action: 'claim' })}>
          Claim secured loot
        </button>
      )}
    </section>
  );
  if (tab === 'How to play')
    return (
      <>
        <section>
          <h3>1 · Find a vein</h3>
          <p>
            Tap or hold below your miner to dig. Tap either side to follow ore. On a keyboard, use ← ↓ →
            or A S D.
          </p>
        </section>
        <section>
          <h3>2 · Get out alive</h3>
          <p>
            Each expedition has a secret heat limit. The deeper you go, the richer the loot. Overheat and
            you lose the contents of your backpack. Time spent standing still is safe.
          </p>
        </section>
        <section>
          <h3>3 · Return to the surface</h3>
          <p>
            Return anytime to secure your haul. Guest progress stays in this browser. Claim in your pack
            to trade for materials, craft gear and help build the foundry.
          </p>
        </section>
        <section>
          <h3>Hidden blocks</h3>
          <p>
            Some dirt hides a quiz. Questions get harder in deeper zones. Try a short answer. A small
            typo is fine. Hints get easier after each miss. Get it right in four tries to draw a mineral.
            After four misses, you’ll see the answer and can keep mining.
          </p>
        </section>
        <section className="legendary-guide">
          <Icon name={'item' + bitkubOre} size={48} />
          <h3>{items[bitkubOre]} · Legendary</h3>
          <p>
            Look for the green symbol from 41 m down. It’s twice as likely in the Abyss.
            Each quiz draw also gives you a {bitkubChance}% chance.
          </p>
          <p>
            Each find adds {bitkubHeatBonus} m to this run’s heat limit. Bring it home to trade
            or upgrade your heat suit to level 7 and beyond.
          </p>
        </section>
        <div className="loot">
          {items.map((name, i) => (
            <span key={name} className="material">
              <Icon name={'item' + i} size={24} />
              {name}
            </span>
          ))}
        </div>
      </>
    );
  if (tab === 'Miner')
    return (
      <>
        <section>
          <h3>{wallet ? short(wallet) : 'Guest miner'}</h3>
          <p>Best depth · {best} m</p>
          <p>Secured items · {count(pending)}{network !== 'Offline' && ' waiting to claim'}</p>
        </section>
        <p>
          {wallet
            ? 'Your linked equipment takes effect on the next expedition.'
            : 'Your progress is saved in this browser.'}
        </p>
        <button className="gold" onClick={() => open('Pack')}>
          Open pack
        </button>
        {wallet && <button onClick={() => act({ action: 'logout' })}>Disconnect</button>}
      </>
    );
  const balance = (
    <section>
      <h3>Owned materials</h3>
      <Loot bag={owned} />
    </section>
  );
  if (tab === 'Pack')
    return (
      <>
        {mine.result === 'mining' && (
          <section>
            <h3>Backpack · at risk</h3>
            <Loot bag={mine.bag} />
            {mine.seq > 0 && (
              <button className="gold" onClick={() => act({ action: 'return' })}>
                Return to surface
              </button>
            )}
          </section>
        )}
        {claim}
        {!wallet ? connect : economy && balance}
        {mine.result === 'mining' && (
          <section>
            <h3>Solana · Iron survey</h3>
            {mine.vein ? <>
              <p>Iron vein at {mine.vein.depth} m · column {mine.vein.x + 1} from the left. Follow the iron marker.</p>
              <p><a target="_blank" rel="noreferrer" href={'https://explorer.solana.com/address/' + solanaClock}>Solana Clock ↗</a> · {mine.vein.archived ? 'Archived slot' : 'Finalized slot'} {mine.vein.slot}</p>
              <button onClick={() => open('Mine')}>Back to mine</button>
            </> : <>
              <p>Locate a vein once per run using Solana’s clock. An archived slot is used if the network is unavailable.</p>
              <button onClick={() => act({action:'survey'})}>Scan with Solana</button>
            </>}
          </section>
        )}
        {mine.result === 'mining' && network === 'KUB Mainnet' && (
          <section>
            <h3>USDT · Heat shield</h3>
            {mine.shield ? <p>Active · +{shieldMeters} m of heat protection this run.</p> : <>
              <p>Hold any <a target="_blank" rel="noreferrer" href={'https://kubscan.com/address/' + kubUsdt}>USDT on KUB ↗</a> to gain {shieldMeters} m of heat protection this run. Balance check only. No spending or approval.</p>
              {wallet ? <button onClick={() => act({action:'shield'})}>Check USDT balance</button> : <p>Link your wallet above to check eligibility.</p>}
            </>}
          </section>
        )}
        {hash && (
          <p className="tx">
            {local ? (
              'Local receipt '
            ) : (
              <a
                target="_blank"
                rel="noreferrer"
                href={'https://' + (view.chainId === 96 ? '' : 'testnet.') + 'kubscan.com/tx/' + hash}
              >
                View transaction ↗{' '}
              </a>
            )}
            {short(hash)}
          </p>
        )}
      </>
    );
  if (!linked)
    return (
      <>
        <p>
          {tab === 'City'
            ? 'Build a communal foundry to turn surplus ore into rare parts.'
            : tab === 'Forge'
              ? 'Craft permanent tools from claimed materials.'
              : 'Swap resources with other miners through public offers.'}
        </p>
        {wallet ? <button onClick={() => act({ action: 'state' })}>Refresh account</button> : connect}
      </>
    );
  if (tab === 'Forge')
    return (
      <>
        {balance}
        <p>Upgrades apply at the start of your next expedition.</p>
        {equipment.map((name, i) => {
          const level = economy.gear[i],
            maxed = level >= maxLevels[i],
            cost = recipe(i, level);
          return (
            <section key={name}>
              <div className="row">
                <h3>
                  {name} · Lv {level}
                </h3>
                <button
                  disabled={maxed || cost.some(([id, n]) => owned[id] < n)}
                  onClick={() => act({ action: 'craft', args: [i] })}
                >
                  {maxed ? 'Max' : 'Craft'}
                </button>
              </div>
              <p>{effects[i]}</p>
              {!maxed && (
                <div className="loot">
                  {cost.map(([id, n]) => (
                    <Material key={id} id={id} n={n} />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </>
    );
  if (tab === 'City')
    return (
      <>
        <section>
          <h3>Underground foundry</h3>
          <p>
            {built
              ? 'The community finished the foundry. Forge rare parts here.'
              : 'Pool ore with miners across this network to unlock rare part crafting for everyone.'}
          </p>
        </section>
        {cityGoals.map((n, i) => {
          const donation = Math.min(n - city[i], owned[i], 10);
          return (
            <section key={i}>
              <div className="row">
                <strong>
                  {items[i]} · {city[i]} / {n}
                </strong>
                <button
                  disabled={!donation}
                  onClick={() => act({ action: 'contribute', args: [i, donation] })}
                >
                  {city[i] >= n ? 'Complete' : 'Donate ' + (donation || '')}
                </button>
              </div>
              <progress max={n} value={city[i]} />
            </section>
          );
        })}
        {balance}
        {built && (
          <section>
            <h3>Forge a part</h3>
            <div className="loot">
              {recipe(6, 0).map(([id, n]) => (
                <Material key={id} id={id} n={n} />
              ))}
            </div>
            {[6, 7, 8].map((id) => (
              <button
                key={id}
                disabled={recipe(6, 0).some(([item, n]) => owned[item] < n)}
                onClick={() => act({ action: 'craft', args: [id] })}
              >
                {items[id]}
              </button>
            ))}
          </section>
        )}
      </>
    );
  const select = (
    label: string,
    id: number,
    set: (id: number) => void,
    value: string,
    update: (v: string) => void,
  ) => (
    <label>
      {label}
      <select value={id} aria-label={label + ' material'} onChange={(e) => set(+e.target.value)}>
        {items.map((name, i) => (
          <option key={i} value={i}>
            {name}
          </option>
        ))}
      </select>
      <input
        aria-label={label + ' quantity'}
        type="number"
        min={1}
        max={1000000}
        value={value}
        onChange={(e) => update(e.target.value)}
      />
    </label>
  );
  return (
    <>
      {balance}
      <section>
        <h3>New offer</h3>
        {select('Give', give, setGive, amount, setAmount)}
        {select('Want', want, setWant, price, setPrice)}
        <button
          className="gold"
          disabled={
            give === want ||
            +amount > owned[give] ||
            [amount, price].some((v) => !Number.isSafeInteger(+v) || +v < 1 || +v > 1000000)
          }
          onClick={() => act({ action: 'createOffer', args: [give, +amount, want, +price], page: 0 })}
        >
          Post offer
        </button>
        <p>Offered items stay locked until traded or canceled.</p>
      </section>
      <div className="row">
        <h3>Public offers</h3>
        <button onClick={() => flip(0)}>Refresh</button>
      </div>
      {!economy.offers.length && <p>No open offers here yet.</p>}
      {economy.offers.map((o) => {
        const mine = o.maker.toLowerCase() === wallet.toLowerCase();
        return (
          <section key={o.id}>
            <p>{mine ? 'Your offer' : short(o.maker)}</p>
            <div className="row">
              <div>
                Get <Material id={o.give} n={o.amount} />
                <br />
                For <Material id={o.want} n={o.price} />
              </div>
              <button
                disabled={!mine && owned[o.want] < o.price}
                onClick={() => act({ action: mine ? 'cancelOffer' : 'acceptOffer', args: [o.id] })}
              >
                {mine ? 'Cancel' : 'Accept'}
              </button>
            </div>
          </section>
        );
      })}
      {(page > 0 || economy.more) && (
        <>
          <button disabled={page === 0} onClick={() => flip(page - 1)}>
            Previous
          </button>
          <button disabled={!economy.more} onClick={() => flip(page + 1)}>
            Next
          </button>
        </>
      )}
    </>
  );
}
