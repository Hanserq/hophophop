import { useRef, useState, type ReactNode } from 'react';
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
      <div role="status">
        {busy ? 'Reading headers…' : error || found.length + ' matching · captured/original bytes'}
      </div>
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
  const detail = useRef<HTMLElement>(null);
  const [chosen, setChosen] = useState<TraceEvent>();
  const [page, setPage] = useState(0);
  if (!visible) return null;
  const devices = snapshot.topology.devices;
  const current = devices.find((d) => d.id === id) ?? devices.find((d) => d.type === 'pc') ?? devices[0];
  const target =
    challenge?.defaultDstIp ??
    devices.find((d) => d.id !== current?.id && d.type === 'pc' && d.interfaces.length)?.interfaces[0].ip;
  const example = target ? 'ping ' + target : 'show';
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
        <section className="offline-pane">
          <h3>Read a local capture</h3>
          <Offline />
        </section>
      ) : (
        <>
          <section className="guide">
            <strong>First capture</strong>
            <span>
              Choose a device, start capture, then run <code>help</code> or <code>{example}</code>. Filter by{' '}
              <code>icmp</code> and select an event to inspect its headers.
            </span>
            <details>
              <summary>Walkthrough &amp; commands</summary>
              <ol>
                <li>
                  In the default Free Sandbox, choose Student PC A and start capture. Run{' '}
                  <code>ping 10.10.1.20</code> to contact PC B through the switch.
                </li>
                <li>
                  Use Pause and Step to follow scheduled events. Play resumes traffic. Stop capture freezes
                  the list without pausing the network.
                </li>
                <li>
                  Try <code>protocol=icmp event=tx_start</code>. Compare source and destination, wire size and
                  payload. Clear the filter to see ARP requests.
                </li>
                <li>
                  Run <code>show</code>, <code>arp</code>, <code>route</code> or <code>status</code>. Use{' '}
                  <code>traceroute 10.10.1.20</code> for one echo's observed path and TTL.
                </li>
                <li>
                  To repair a fault, compare the host gateway with the router. Use{' '}
                  <code>set gateway eth0 10.10.1.1</code> only if that is the correct subnet. Check the
                  attached device's status, then use <code>link LINK_ID up</code>. Retest before grading.
                </li>
              </ol>
              Simulation uses virtual devices only. Offline file reads local Ethernet PCAP or PCAPNG headers
              (4 MiB, 2,000 frames). No upload or live sniffing.
            </details>
          </section>
          {challenge && (
            <details className="fault" open>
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
          <div className="lab-columns">
            <div className="card terminal">
              <h3>Device terminal</h3>
              <label htmlFor="device">Simulated device</label>
              {!current && <p>Add a PC to the network to run commands.</p>}
              <select
                id="device"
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
              <div className="examples">
                {['help', example, 'status'].map((cmd) => (
                  <button key={cmd} onClick={() => setInput(cmd)}>
                    {cmd}
                  </button>
                ))}
              </div>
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
                  placeholder="Enter command"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                />
                <button className="primary" disabled={!current || !input.trim()}>
                  Run
                </button>
              </form>
              <div className="lab-list" aria-live="polite" tabIndex={0}>
                {!history.length && <pre>Choose a command above or type your own, then press Enter.</pre>}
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
            <div className="card events">
              <h3>
                Synthetic capture <small>{snapshot.virtualTimeMs.toFixed(1)} ms</small>
              </h3>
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
                placeholder="Filter by protocol, address or event"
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
              {!rows.length && (
                <p role="status">
                  {cap.rows.length
                    ? 'No matches. Try a shorter filter.'
                    : cap.running
                      ? 'Listening. Run a ping to generate traffic.'
                      : 'Start capture to record new events.'}
                </p>
              )}
              <div className="lab-list">
                {rows.slice(index * 40, index * 40 + 40).map((e) => (
                  <button
                    key={e.seq}
                    aria-pressed={chosen === e}
                    onClick={() => {
                      setChosen(e);
                      if (window.matchMedia('(max-width: 1000px)').matches) detail.current?.focus();
                      detail.current?.scrollTo(0, 0);
                    }}
                  >
                    <span>
                      #{e.seq} · {e.timeMs.toFixed(3)} ms
                    </span>
                    <b>
                      {e.protocol} · {e.wireBytes} B
                    </b>
                    <span>
                      {e.ip?.srcIp ?? e.frame.srcMac} → {e.ip?.dstIp ?? e.frame.dstMac}
                    </span>
                    <span>
                      {e.kind} · {e.deviceId} {e.linkId}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <section className="packet-detail" tabIndex={-1} ref={detail}>
              <h3>Packet details</h3>
              {!chosen && (
                <p>Select a captured event to compare this hop’s frame with its end-to-end headers.</p>
              )}
              {chosen && (
                <>
                  <strong>
                    Pinned · {chosen.packetId} · hop {chosen.hopIndex} {chosen.linkId}
                  </strong>
                  {renderPacket(chosen)}
                </>
              )}
            </section>
          </div>
        </>
      )}
    </section>
  );
}
