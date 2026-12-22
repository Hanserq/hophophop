import { useState } from 'react';
import { Copy, Download, Upload, X } from 'lucide-react';
import { Topology } from '../engine/model.ts';
import {
  encodeTopologyToHash,
  parseTopologyFromJson,
  serializeTopologyToJson,
} from '../engine/serialization.ts';

export function SaveLoadModal({
  topology,
  onLoadTopology,
  onNotify,
  onClose,
}: {
  topology: Topology;
  onLoadTopology: (t: Topology) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(() => serializeTopologyToJson(topology));
  const [error, setError] = useState<string | null>(null);

  const handleDownload = () => {
    const blob = new Blob([serializeTopologyToJson(topology)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${topology.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Downloaded topology JSON locally.');
  };

  const handleSaveLocal = () => {
    localStorage.setItem('hop-hop-hop-saved-topology', serializeTopologyToJson(topology));
    onNotify('Saved topology to localStorage.');
  };

  const handleRestoreLocal = () => {
    const raw = localStorage.getItem('hop-hop-hop-saved-topology');
    if (!raw) {
      setError('No local save found yet.');
      return;
    }
    const res = parseTopologyFromJson(raw);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onLoadTopology(res.topology);
    onNotify('Loaded saved topology from localStorage.');
    onClose();
  };

  const handleCopyShareLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}${encodeTopologyToHash(topology)}`;
    try {
      await navigator.clipboard.writeText(url);
      onNotify('Copied shareable local URL hash to clipboard.');
    } catch {
      setText(url);
      onNotify('Clipboard unavailable — URL shown in editor.');
    }
  };

  const handleApplyJson = () => {
    const res = parseTopologyFromJson(text);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError(null);
    onLoadTopology(res.topology);
    onNotify(`Loaded "${res.topology.name}".`);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Save, Load and Share Locally" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>Save, Load & Share Locally</h2>
            <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
              Fully offline — no account, no cloud upload, no external server.
            </div>
          </div>
          <button className="btn btn-icon" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            <button className="btn btn-primary" onClick={handleSaveLocal}>
              Save to Browser
            </button>
            <button className="btn" onClick={handleRestoreLocal}>
              <Upload size={14} /> Restore Browser Save
            </button>
            <button className="btn" onClick={handleDownload}>
              <Download size={14} /> Download JSON
            </button>
            <button className="btn" onClick={handleCopyShareLink}>
              <Copy size={14} /> Copy Share URL
            </button>
          </div>

          <div className="field-row">
            <label>Topology JSON (edit or paste to load)</label>
            <textarea
              rows={12}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError(null);
              }}
            />
          </div>

          {error && (
            <div className="check-result fail">
              <h5>Validation failed</h5>
              <div>{error}</div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-emerald" onClick={handleApplyJson}>
            Apply JSON Topology
          </button>
        </div>
      </div>
    </div>
  );
}
