import { useState, type ReactNode } from 'react';
import type { NetworkSimulator } from '../engine/simulator.ts';
import type { EngineSnapshot, TraceEvent } from '../engine/model.ts';
import type { ChallengeInstance } from '../engine/challengeSandbox.ts';
import { command, evidence, matches, type Reply } from '../engine/lab.ts';
import { decodeCapture, fileLimit } from '../engine/offline.ts';

const exercises = {
  'multi-subnet-outage':
    'Compare show with the router interface. Trace the failed ping, check status at the router and restore the link. Inspect queue delay under load before grading.',
  'loop-storm-audit':
    'Break the loop. Ping twice and filter device=pc-c protocol=icmp. Compare leakage and mac tables after replacing the hub.',
  'service-defense':
    'Check guest status and cable the guest. Request DHCP in Inspect. Filter protocol=dns during a lookup. Repair the record and test the firewall policy.',
  'campus-sla-wireless':
    'Restore wireless coverage. Compare route on both routers with event=forward_route. Repair missing routes in Inspect and check RTT under load.',
  'arq-diagnostics': '',
};

function Offline() {
  const [rows, setRows] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const found = rows.filter((r) => r.toLowerCase().includes(query.toLowerCase()));
  return (
    <>
      <p>
        Local Ethernet PCAP / PCAPNG · 4 MiB · 2,000 frames. Headers only. No upload. Leave this mode to
        discard.
      </p>
      <input
        type="file"
        aria-label="Open capture"
        accept=".pcap,.pcapng,.cap"
        disabled={busy}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          setBusy(true);
          setRows([]);
          setError('');
          setQuery('');
          try {
            if (file.size > fileLimit) throw new Error('Limit 4 MiB.');
            setRows(decodeCapture(await file.arrayBuffer()));
          } catch (err) {
            setError(String(err));
          } finally {
            setBusy(false);
          }
        }}
      />
      <div role="status">{error || found.length + ' matching · captured/original bytes'}</div>
      <input
        aria-label="Find in file"
        placeholder="Find address or header"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="lab-list" tabIndex={0}>
        {found.map((r, i) => (
          <p key={i}>{r}</p>
        ))}
      </div>
    </>
  );
}

export function Lab({
  sim,
  snapshot,
  challenge,
  sync,
  visible,
  renderPacket,
}: {
  sim: NetworkSimulator;
  snapshot: EngineSnapshot;
  challenge?: ChallengeInstance;
  sync: () => void;
  visible: boolean;
  renderPacket: (e: TraceEvent) => ReactNode;
}) {
  const [offline, setOffline] = useState(false);
  const [id, setId] = useState(challenge?.defaultSrcId || '');
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<(Reply & { prompt: string })[]>([]);
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<TraceEvent>();
  const [page, setPage] = useState(0);
  if (!visible) return null;
  const devices = snapshot.topology.devices;
  const current = devices.find((d) => d.id === id) ?? devices.find((d) => d.type === 'pc') ?? devices[0];
  const load = snapshot.flows.find((f) => f.active && f.label === 'Lab load');
  const stream = challenge?.streamConfig;
  const cap = sim.capture;
  const rows = offline ? [] : cap.rows.filter((e) => !query || matches(e, query)).reverse();
  const index = Math.min(page, Math.max(0, Math.ceil(rows.length / 40) - 1));
  const trace = history.some((h) => h.path) ? sim.getFullTrace() : [];
  return (
    <section className="netlab">
      <div className="tabs" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <button className={!offline ? 'active' : ''} onClick={() => setOffline(false)}>
          Simulation
        </button>
        <button className={offline ? 'active' : ''} onClick={() => setOffline(true)}>
          Offline file
        </button>
      </div>
      {offline ? (
        <Offline />
      ) : (
        <>
          {challenge && (
            <details open>
              <summary>Fault isolation · {challenge.defaultDstIp}</summary>
              <p>{exercises[challenge.id]} Select Grade Solution to test your repair.</p>
              <button
                onClick={() => {
                  setId(challenge.defaultSrcId!);
                  setInput('traceroute ' + challenge.defaultDstIp);
                }}
              >
                Prepare path test
              </button>
              {stream && (
                <button
                  onClick={() => {
                    if (load) sim.stopTrafficFlow(load.id);
                    else sim.startTrafficFlow({ ...stream, label: 'Lab load' });
                    sync();
                  }}
                >
                  {load ? 'Stop load' : 'Start load · ' + (stream.rateBps / 1000000).toFixed(1) + ' Mbps'}
                </button>
              )}
              {load && (
                <p>
                  {load.sentPackets} sent · {load.droppedPackets} dropped
                </p>
              )}
            </details>
          )}
          <div className="card">
            <strong>Device terminal · simulated</strong>
            <select
              aria-label="Terminal device"
              value={current?.id ?? ''}
              onChange={(e) => setId(e.target.value)}
            >
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} · {d.id} {d.interfaces[0]?.ip}
                </option>
              ))}
            </select>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!current || !input.trim()) return;
                const reply = command(sim, current.id, input);
                setHistory([{ ...reply, prompt: current.id + ' › ' + input }, ...history].slice(0, 12));
                setInput('');
                sync();
              }}
            >
              <input
                aria-label="Command"
                autoComplete="off"
                maxLength={140}
                placeholder="help or ping IPv4"
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
              <button disabled={!current}>Run</button>
            </form>
            <div className="lab-list" aria-live="polite" tabIndex={0}>
              {history.map((h, i) => {
                const p = snapshot.probes.find((p) => p.probeId === h.probe);
                return (
                  <pre key={history.length - i}>
                    {h.prompt}
                    {'\n'}
                    {h.message} {p && evidence(p, trace, !!h.path)}
                  </pre>
                );
              })}
            </div>
          </div>
          <div className="card">
            <strong>Synthetic capture · {snapshot.virtualTimeMs.toFixed(1)} ms</strong>
            <div>
              <button
                onClick={() => {
                  cap.running = !cap.running;
                  sync();
                }}
              >
                {cap.running ? 'Stop capture' : 'Start capture'}
              </button>
              <button
                onClick={() => {
                  cap.clear();
                  setChosen(undefined);
                  setPage(0);
                  sync();
                }}
              >
                Clear
              </button>
            </div>
            <small>
              Pause and step with playback. {rows.length} matches · {cap.discarded} expired
            </small>
            <input
              aria-label="Capture filter"
              placeholder="icmp src=10.10.1.10"
              maxLength={120}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
                setChosen(undefined);
              }}
            />
            <details>
              <summary>Filter syntax</summary>Combine words and exact fields with spaces. Use protocol, src,
              dst, addr, device, event, link, packet or probe. Example: protocol=icmp event=tx_start
            </details>
            {rows.length > 40 && (
              <div>
                <button disabled={!index} onClick={() => setPage(index - 1)}>
                  Newer
                </button>{' '}
                {index + 1}{' '}
                <button disabled={(index + 1) * 40 >= rows.length} onClick={() => setPage(index + 1)}>
                  Older
                </button>
              </div>
            )}
            <div className="lab-list">
              {rows.slice(index * 40, index * 40 + 40).map((e) => (
                <button key={e.seq} aria-pressed={chosen === e} onClick={() => setChosen(e)}>
                  #{e.seq} · {e.timeMs.toFixed(3)} ms · {e.protocol} · {e.wireBytes} B<br />
                  {e.ip?.srcIp ?? e.frame.srcMac} → {e.ip?.dstIp ?? e.frame.dstMac}
                  <br />
                  {e.kind} · {e.deviceId} {e.linkId}
                </button>
              ))}
            </div>
          </div>
          {chosen && (
            <>
              <strong>
                Pinned · {chosen.packetId} · hop {chosen.hopIndex} {chosen.linkId}
              </strong>
              {renderPacket(chosen)}
            </>
          )}
        </>
      )}
    </section>
  );
}
