import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowDownToLine, ArrowUp, ArrowUpFromLine, Beer, CalendarDays, Car, Check, CheckCheck, ChevronDown, ChevronRight, CircleHelp, ClipboardList, Euro, ExternalLink, Eye, EyeOff, History, LogOut, MapPin, Pencil, Plus, RefreshCw, Search, Settings, ShieldCheck, Shirt, Star, Trash2, Users, X } from 'lucide-react';
import { STORAGE_KEY, DEFAULT_LINE_POINTS_CAP, MECKATZER_SPONSOR_ID, meckatzerCratesUsed, jerseyOverview, jerseyAssignmentError, normalizeJerseyNumbers, parseJerseyNumbers, dutyPoints, exampleData, validateState, addPlayer, removePlayer, addEntry, updateEntry, matchFactor, playerMatchBreakdown, statistics, nextMatchId, initializeFinanceJournal, recordFinanceChanges, resetFinances } from './model.js';
import Expenses, { ExpenseForm, ReimbursementForm, TreasurySummary } from './Expenses.jsx';
import FinanceJournal from './FinanceJournal.jsx';
import { JERSEYS, JERSEY_NUMBERS } from './jerseys.config.js';

const number = value => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 }).format(value);
const euro = value => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(value);
const dateLabel = value => new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date(`${value}T12:00:00`));
const shortDate = value => new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: 'short' }).format(new Date(`${value}T12:00:00`));
const initials = name => name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase();
const MECKATZER_CRATES = 10;
const beerSponsor = (data, entry) => {
  const sponsorId = entry.sponsorId ?? entry.playerId;
  return sponsorId === MECKATZER_SPONSOR_ID ? 'Meckatzer' : data.players.find(player => player.id === sponsorId)?.name || 'Unbekannter Sponsor';
};
const dutyOptions = [['ref1', '1. Schiri'], ['ref2', '2. Schiri'], ['table', 'Tafel'], ['lines', 'Linien'], ['tablet', 'Tablet']];

function DutySelect({ entry, name, disabled, onChange }) {
  const active = dutyOptions.filter(([field]) => entry[field] > 0);
  const legacy = active.length > 1 || active.some(([field]) => entry[field] > 1);
  const value = legacy ? 'legacy' : active[0]?.[0] || '';
  return <div className="duty-select"><select aria-label={`${name}: Dienst`} disabled={disabled} value={value} onChange={event => onChange(Object.fromEntries(dutyOptions.map(([field]) => [field, field === event.target.value ? 1 : 0])))}>
    <option value="">Kein Dienst</option>
    {legacy && <option value="legacy" disabled>{active.map(([field, label]) => `${label}${entry[field] > 1 ? ` (${entry[field]})` : ''}`).join(' + ')}</option>}
    {dutyOptions.map(([field, label]) => <option key={field} value={field}>{label}</option>)}
  </select><ChevronDown size={15} aria-hidden="true" /></div>;
}

function loadData() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return { data: saved ? validateState(JSON.parse(saved)) : exampleData(), warning: '' };
  } catch {
    return { data: exampleData(), warning: 'Gespeicherte Daten konnten nicht geladen werden. Beispieldaten sind geöffnet. Änderungen ersetzen die lokale Speicherung.' };
  }
}

function IconButton({ label, children, className = '', ...props }) {
  return <button className={`icon-button ${className}`} title={label} aria-label={label} {...props}>{children}</button>;
}

function JerseyRow({ player, players, readOnly, onChange, onRevertPayment }) {
  const [numberDraft, setNumberDraft] = useState(player.jerseyNumber ?? '');
  const error = jerseyAssignmentError(numberDraft, player.id, players, JERSEY_NUMBERS);
  const invalid = Boolean(error);
  return <li className={`jersey-row ${player.jerseyPaid ? 'is-paid' : ''}`}>
    <strong>{player.name}</strong>
    <label className="jersey-number"><span>Trikot-Nr.</span><input type="text" inputMode="numeric" placeholder="z. B. 7, 10" value={numberDraft} disabled={readOnly} aria-label={`Trikotnummer von ${player.name}`} aria-invalid={invalid} onChange={event => {
      const value = event.target.value;
      setNumberDraft(value);
      if (!jerseyAssignmentError(value, player.id, players, JERSEY_NUMBERS)) onChange({ jerseyNumber: normalizeJerseyNumbers(value, JERSEY_NUMBERS) });
    }} />{invalid && <small role="alert">{error}</small>}</label>
    <div className="jersey-payment">{player.jerseyPaid ? <><span><Check size={15} />Bezahlt</span>{!readOnly && <button type="button" className="jersey-revert" aria-label={`Zahlung von ${player.name} zurücksetzen`} onClick={onRevertPayment}>Zurücksetzen</button>}</> : <button type="button" className="button secondary jersey-pay-button" disabled={readOnly} aria-label={`${player.name} als bezahlt markieren`} onClick={() => onChange({ jerseyPaid: true })}>Als bezahlt markieren</button>}</div>
  </li>;
}

function SortHeader({ field, sortField = field, label, sortLabel = label, sort, onSort, className = '', children }) {
  const active = sort.field === field || sort.field === sortField;
  const defaultDirection = sortField === 'performance' ? 'desc' : 'asc';
  const nextDirection = sort.field === sortField ? (sort.direction === 'asc' ? 'desc' : 'asc') : defaultDirection;
  return <th scope="col" className={className} aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined}>
    <span className="stats-header-label"><button type="button" className="stats-sort-button" title={`${sortLabel} ${nextDirection === 'asc' ? 'aufsteigend' : 'absteigend'} sortieren`} onClick={() => onSort(current => ({ field: sortField, direction: current.field === sortField ? (current.direction === 'asc' ? 'desc' : 'asc') : defaultDirection }))}>
      {label}<span className="stats-sort-indicator" aria-hidden="true">{active && (sort.direction === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />)}</span>
    </button>{children}</span>
  </th>;
}

function ScoreHelp({ label, text }) {
  const tooltipId = useId();
  const buttonRef = useRef(null);
  const hideTimer = useRef(null);
  const [tooltip, setTooltip] = useState(null);

  function showTooltip() {
    clearTimeout(hideTimer.current);
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const left = Math.max(140, Math.min(window.innerWidth - 140, rect.left + rect.width / 2));
    const below = rect.bottom + 96 < window.innerHeight;
    setTooltip({ left, top: below ? rect.bottom + 8 : rect.top - 8, placement: below ? 'below' : 'above' });
  }

  function hideTooltip(delay = true) {
    clearTimeout(hideTimer.current);
    if (delay) hideTimer.current = setTimeout(() => setTooltip(null), 160);
    else setTooltip(null);
  }

  useEffect(() => () => clearTimeout(hideTimer.current), []);

  return <>
    <button ref={buttonRef} type="button" className="icon-button score-help" aria-label={label} aria-describedby={tooltip ? tooltipId : undefined} onPointerEnter={showTooltip} onPointerLeave={() => hideTooltip()} onFocus={showTooltip} onBlur={() => hideTooltip(false)}>
      <CircleHelp size={14} />
    </button>
    {tooltip && createPortal(<div id={tooltipId} className="score-tooltip" role="tooltip" data-placement={tooltip.placement} style={{ left: tooltip.left, top: tooltip.top }} onPointerEnter={() => clearTimeout(hideTimer.current)} onPointerLeave={() => hideTooltip()}>{text}</div>, document.body)}
  </>;
}

function Avatar({ name, index = 0, scoreSoll, scoreIst, excluded = false }) {
  const hue = avatarHue(scoreSoll, scoreIst, excluded);
  const style = hue === null ? undefined : { backgroundColor: `hsl(${hue} 75% 89%)`, color: `hsl(${hue} 60% 30%)` };
  return <span className={`avatar avatar-${index % 4}`} style={style} title={excluded ? 'Außerhalb der Wertung' : undefined} aria-hidden="true">{excluded ? <Star size={18} fill="currentColor" strokeWidth={2} /> : initials(name)}</span>;
}

function avatarHue(scoreSoll, scoreIst, excluded) {
  if (excluded) return 120;
  const ratio = scoreSoll > 0 ? scoreIst / scoreSoll : null;
  return ratio === null ? null : Math.round(120 * Math.min(ratio, 1));
}

function performanceRatio(player) {
  if (player.isExemptFromPoints) return Number.POSITIVE_INFINITY;
  return player.scoreSoll > 0 ? player.scoreIst / player.scoreSoll : null;
}

function Modal({ title, children, onClose, wide = false, dismissible = true }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} className={`modal ${wide ? 'modal-wide' : ''}`} onCancel={event => { if (dismissible) onClose(); else event.preventDefault(); }}>
    <div className="modal-heading"><h2>{title}</h2><IconButton label="Schließen" disabled={!dismissible} onClick={onClose}><X size={20} /></IconButton></div>
    {children}
  </dialog>;
}

function ResetFinanceDialog({ onReset, onClose, onBackup }) {
  const [password, setPassword] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <Modal title="Kasse zurücksetzen?" onClose={onClose} dismissible={!busy}>
    <p className="confirm-copy">Der gesamte Verlauf wird endgültig gelöscht und der Kassenstand auf 0 € gesetzt. Einnahmen und Ausgaben bleiben erhalten. Der Ausgleich wird als Kassenreset gespeichert.</p>
    <button type="button" className="text-button" disabled={busy} onClick={onBackup}><ArrowDownToLine size={16} />Backup exportieren</button>
    <form onSubmit={async event => {
      event.preventDefault();
      if (busy || !confirmed) return;
      setBusy(true);
      setError('');
      try { await onReset(password); }
      catch (caught) { setError(caught.message || 'Zurücksetzen nicht möglich. Bitte erneut versuchen.'); }
      finally { setPassword(''); setBusy(false); }
    }}>
      <label className="reset-confirmation"><input type="checkbox" required checked={confirmed} disabled={busy} onChange={event => setConfirmed(event.target.checked)} /><span>Verlauf endgültig löschen und Kasse auf 0 setzen</span></label>
      <label className="field">Admin-Passwort<div className="password-field"><input autoFocus type={visible ? 'text' : 'password'} autoComplete="current-password" required disabled={busy} value={password} onChange={event => setPassword(event.target.value)} /><button type="button" disabled={busy} aria-label={visible ? 'Passwort verbergen' : 'Passwort anzeigen'} title={visible ? 'Passwort verbergen' : 'Passwort anzeigen'} onClick={() => setVisible(current => !current)}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="button secondary" disabled={busy} onClick={onClose}>Abbrechen</button><button className="button danger" disabled={busy || !confirmed || !password}><Trash2 size={16} />{busy ? 'Wird zurückgesetzt …' : 'Endgültig zurücksetzen'}</button></div>
    </form>
  </Modal>;
}

function NumericInput({ value, onChange, label, integer = false, disabled = false, className = '', decimalPlaces = null }) {
  const format = amount => decimalPlaces === null ? String(amount) : amount.toFixed(decimalPlaces);
  const [draft, setDraft] = useState(format(value));
  useEffect(() => setDraft(current => current !== '' && Number(current) === value ? current : decimalPlaces === null ? String(value) : value.toFixed(decimalPlaces)), [value, decimalPlaces]);
  function submit() {
    const parsed = Number(draft);
    if (draft.trim() === '' || !Number.isFinite(parsed) || parsed < 0 || (integer && !Number.isSafeInteger(parsed))) {
      setDraft(format(value));
      return;
    }
    setDraft(format(parsed));
    onChange(parsed);
  }
  return <input className={`number-input ${className}`} type="number" min="0" step={integer ? '1' : '0.01'} inputMode={integer ? 'numeric' : 'decimal'} value={draft} disabled={disabled} aria-label={label} onChange={event => {
    setDraft(event.target.value);
    const parsed = Number(event.target.value);
    if (event.target.value !== '' && Number.isFinite(parsed) && parsed >= 0 && (!integer || Number.isSafeInteger(parsed))) onChange(parsed);
  }} onBlur={submit} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />;
}

function Toggle({ value, onChange, label, driver = false, disabled = false }) {
  return <label className={`check-toggle ${value ? 'is-checked' : ''} ${driver ? 'driver-toggle' : ''} ${disabled ? 'is-disabled' : ''}`} title={label}>
    <input type="checkbox" checked={value} disabled={disabled} onChange={event => onChange(event.target.checked)} aria-label={label} />
    <span>{value ? (driver ? <Car size={16} /> : <Check size={16} />) : <span className="check-empty" />}</span>
  </label>;
}

function PlayerForm({ data, player, onSave, onClose, fromRoster }) {
  const [name, setName] = useState(player?.name || '');
  const [isExemptFromPoints, setIsExemptFromPoints] = useState(player?.isExemptFromPoints ?? false);
  const [error, setError] = useState('');
  return <Modal title={player ? 'Spieler bearbeiten' : 'Spieler anlegen'} onClose={onClose}>
    <form onSubmit={event => {
      event.preventDefault();
      try {
        let next = player ? { ...data, players: data.players.map(item => item.id === player.id ? { ...item, name: name.trim().replace(/\s+/g, ' ') } : item) } : addPlayer(data, name);
        const playerId = player?.id || next.players.at(-1).id;
        next = validateState({ ...next, players: next.players.map(item => item.id === playerId ? { ...item, isExemptFromPoints } : item) });
        onSave(next, fromRoster ? next.players.at(-1).id : null);
      } catch (caught) { setError(caught.message); }
    }}>
      <label className="field">Name<input autoFocus required maxLength={80} placeholder="Vorname, bei Bedarf Nachname" value={name} onChange={event => setName(event.target.value)} /></label>
      <label className="reset-confirmation"><input type="checkbox" checked={isExemptFromPoints} onChange={event => setIsExemptFromPoints(event.target.checked)} /><span>Außerhalb der Wertung<br /><small>Dienste bleiben erfasst, zählen aber nicht zu IST oder SOLL.</small></span></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>Abbrechen</button><button className="button primary"><Check size={17} />{player ? 'Speichern' : 'Spieler anlegen'}</button></div>
    </form>
  </Modal>;
}

function BeerEntryForm({ data, entry, onSave, onClose }) {
  const [values, setValues] = useState(entry || { sponsorId: data.players[0]?.id || MECKATZER_SPONSOR_ID, date: new Date().toLocaleDateString('en-CA'), crates: 1, note: '' });
  const [error, setError] = useState('');
  const field = (key, value) => setValues(current => ({ ...current, [key]: value }));
  return <Modal title={entry ? 'Biereintrag bearbeiten' : 'Kiste eintragen'} onClose={onClose}>
    <form onSubmit={event => {
      event.preventDefault();
      try {
        const item = { id: entry?.id || crypto.randomUUID(), sponsorId: values.sponsorId ?? entry?.playerId, date: values.date, crates: Number(values.crates), note: values.note.trim() };
        const beerEntries = entry ? (data.beerEntries || []).map(current => current.id === entry.id ? item : current) : [...(data.beerEntries || []), item];
        onSave(validateState({ ...data, beerEntries }));
      } catch (caught) { setError(caught.message); }
    }}>
      <label className="field">Sponsor<select autoFocus required value={values.sponsorId ?? values.playerId} onChange={event => field('sponsorId', event.target.value)}>{data.players.map(player => <option key={player.id} value={player.id}>{player.name}</option>)}<option value={MECKATZER_SPONSOR_ID}>Meckatzer</option></select></label>
      <div className="form-grid"><label className="field">Datum<input type="date" required value={values.date} onChange={event => field('date', event.target.value)} /></label><label className="field">Kisten<input type="number" required min="1" step="1" value={values.crates} onChange={event => field('crates', event.target.value)} /></label></div>
      <label className="field">Anlass oder Kommentar <span className="optional-label">Optional</span><input maxLength={160} placeholder="Training, Auswärtsspiel …" value={values.note} onChange={event => field('note', event.target.value)} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>Abbrechen</button><button className="button primary"><Check size={17} />{entry ? 'Speichern' : 'Eintragen'}</button></div>
    </form>
  </Modal>;
}

async function requestVlw(path, token, options = {}) {
  const response = await fetch(`http://127.0.0.1:4179/api/vlw${path}`, {
    ...options,
    headers: { ...options.headers, Authorization: `Bearer ${token}` },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `Lokaler VLW-Dienst antwortet mit HTTP ${response.status}.`);
  return result;
}

function VlwBrowser({ readOnly }) {
  const [token, setToken] = useState(() => sessionStorage.getItem('tsb-vlw-local-token') || '');
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState(null);
  const [publicDirectory, setPublicDirectory] = useState(null);
  const [publicLoading, setPublicLoading] = useState(true);
  const [publicError, setPublicError] = useState('');
  const [showLocalConnection, setShowLocalConnection] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    fetch(`${import.meta.env.BASE_URL}vlw-directory.json`, { cache: 'no-cache' })
      .then(response => {
        if (!response.ok) throw new Error(`Der öffentliche VLW-Snapshot antwortet mit HTTP ${response.status}.`);
        return response.json();
      })
      .then(directory => {
        if (!Array.isArray(directory.teams) || !Array.isArray(directory.leagues)) throw new Error('Der öffentliche VLW-Snapshot ist ungültig.');
        if (!active) return;
        setPublicDirectory(directory);
        setStatus({ teams: directory.teams.length, players: directory.players, importedAt: directory.importedAt });
      })
      .catch(caught => { if (active) setPublicError(caught.message || 'Der öffentliche VLW-Snapshot konnte nicht geladen werden.'); })
      .finally(() => { if (active) setPublicLoading(false); });
    return () => { active = false; };
  }, []);

  function handleExpiredCode(caught) {
    if (caught.status !== 401) return false;
    sessionStorage.removeItem('tsb-vlw-local-token');
    setToken('');
    setConnected(false);
    setStatus(publicDirectory ? { teams: publicDirectory.teams.length, players: publicDirectory.players, importedAt: publicDirectory.importedAt } : null);
    setResults([]);
    setShowLocalConnection(true);
    setError('Der Zugriffscode ist abgelaufen. Bitte den aktuellen Code aus dem Terminal eingeben, in dem npm run vlw:local läuft.');
    return true;
  }

  async function connect(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const current = await requestVlw('/status', token.trim());
      sessionStorage.setItem('tsb-vlw-local-token', token.trim());
      setToken(token.trim());
      setStatus(current);
      setConnected(true);
      setShowLocalConnection(false);
      setMessage('');
    } catch (caught) {
      if (caught.status === 401) {
        sessionStorage.removeItem('tsb-vlw-local-token');
        setToken('');
        setError('Der Zugriffscode ist ungültig oder veraltet. Bitte den aktuellen Code aus dem Terminal eingeben.');
      } else setError(caught instanceof TypeError ? 'Der lokale Dienst ist nicht erreichbar. Starte zuerst npm run vlw:local.' : caught.message);
      setConnected(false);
      setShowLocalConnection(true);
    } finally { setBusy(false); }
  }

  async function searchTeams(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (connected) {
        const result = await requestVlw(`/search?q=${encodeURIComponent(query)}`, token);
        setResults(result.teams);
      } else {
        const search = query.trim().toLocaleLowerCase('de-DE');
        setResults(publicDirectory.teams.filter(team => team.name.toLocaleLowerCase('de-DE').includes(search) || team.players.some(player => player.toLocaleLowerCase('de-DE').includes(search))).slice(0, 100));
      }
    } catch (caught) {
      if (!handleExpiredCode(caught)) setError(caught instanceof TypeError ? 'Die Verbindung zum lokalen Dienst wurde unterbrochen.' : caught.message);
    }
    finally { setBusy(false); }
  }

  async function importTeams() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const imported = await requestVlw('/import', token, { method: 'POST' });
      setStatus(imported);
      setResults([]);
      setQuery('');
      setMessage(`${imported.teams} Mannschaften und ${imported.players} sichtbare Spieler lokal gespeichert. Zum Online-Veröffentlichen npm run vlw:publish ausführen und die Änderungen veröffentlichen.`);
    } catch (caught) {
      if (!handleExpiredCode(caught)) setError(caught instanceof TypeError ? 'Der VLW-Abruf oder die Verbindung zum lokalen Dienst ist fehlgeschlagen.' : caught.message);
    }
    finally { setBusy(false); }
  }

  function disconnect() {
    sessionStorage.removeItem('tsb-vlw-local-token');
    setToken('');
    setConnected(false);
    setStatus(publicDirectory ? { teams: publicDirectory.teams.length, players: publicDirectory.players, importedAt: publicDirectory.importedAt } : null);
    setResults([]);
    setMessage('');
    setError('');
    setShowLocalConnection(false);
  }

  return <main className="team-page vlw-page">
    <div className="breadcrumb"><span>{readOnly ? 'Öffentlicher Snapshot' : 'Mannschaft'}</span><ChevronRight size={13} /><span>VLW-Mannschaften</span></div>
    <div className="team-heading"><div><span className="eyebrow">{readOnly ? 'ÖFFENTLICHE SPIELERDATEN' : 'VLW-MANNSCHAFTSVERZEICHNIS'}</span><h1>VLW-Mannschaften</h1><p>Oberliga bis Bezirksklasse</p></div>{!readOnly && (connected ? <button className="button secondary" disabled={busy} onClick={importTeams}><RefreshCw size={16} className={busy ? 'spinning' : ''} />{busy ? 'Import läuft …' : 'VLW-Daten aktualisieren'}</button> : <button className="button secondary" onClick={() => setShowLocalConnection(current => !current)}>{showLocalConnection ? 'Verbindung schließen' : 'Lokalen Import verbinden'}</button>)}</div>
    {showLocalConnection && !readOnly && !connected && <section className="vlw-connect"><div><strong>Lokaler Import</strong><span>Zum Aktualisieren der veröffentlichten Daten den Importdienst auf diesem Gerät verbinden.</span></div><form onSubmit={connect}><label className="field">Einmaliger Zugriffscode<input type="password" autoComplete="off" required value={token} onChange={event => setToken(event.target.value)} /></label><button className="button primary" disabled={busy || !token.trim()}><Check size={16} />{busy ? 'Verbinde …' : 'Verbinden'}</button></form></section>}
    <div className="vlw-toolbar"><span className="vlw-db-status"><span />{publicLoading ? 'Öffentlicher Stand wird geladen …' : publicError ? 'Öffentlicher Stand nicht verfügbar' : `${status?.teams || 0} Mannschaften · ${status?.players || 0} Spieler${status?.importedAt ? ` · Stand ${new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' }).format(new Date(status.importedAt))}` : ''}`}</span>{connected && !readOnly && <button type="button" className="text-button" onClick={disconnect}>Trennen</button>}</div>
      <form className="vlw-search" onSubmit={searchTeams}><div className="search-box"><Search size={18} /><input autoFocus placeholder="Mannschaft oder Spieler suchen …" aria-label="VLW-Mannschaften oder Spieler suchen" value={query} onChange={event => setQuery(event.target.value)} /></div><button className="button primary" disabled={busy || !query.trim() || (!connected && !publicDirectory)}><Search size={16} />Suchen</button></form>
      {publicError && <p className="form-error vlw-error" role="alert">{publicError}</p>}
      {message && <p className="vlw-message" role="status">{message}</p>}
      {results.length ? <div className="vlw-results" aria-live="polite">{results.map(team => <article className="vlw-result" key={team.id}><div className="vlw-result-heading"><div><span className="eyebrow">{team.league}</span><h2>{team.name}</h2></div><a className="button secondary vlw-team-link" href={team.url} target="_blank" rel="noreferrer">Mannschaft öffnen<ExternalLink size={15} /></a></div><div className="vlw-player-list" aria-label={`Spieler von ${team.name}`}>{team.players.map(player => <span key={player}>{player}</span>)}</div></article>)}</div> : query && !busy ? <p className="vlw-empty">Keine Mannschaft oder Spieler gefunden.</p> : !query && <p className="vlw-empty">Suchergebnisse werden hier angezeigt.</p>}
    {error && <p className="form-error vlw-error" role="alert">{error}</p>}
  </main>;
}

function MatchForm({ data, match, onSave, onClose }) {
  const [values, setValues] = useState(match || { id: nextMatchId(data), date: new Date().toLocaleDateString('en-CA'), location: '', opponent: '', standardKm: 0 });
  const [error, setError] = useState('');
  const field = (key, value) => setValues(current => ({ ...current, [key]: value }));
  return <Modal title={match ? 'Spieltag bearbeiten' : 'Neuer Spieltag'} onClose={onClose}>
    <form onSubmit={event => {
      event.preventDefault();
      try {
        const clean = { ...values, location: values.location.trim(), opponent: values.opponent.trim() };
        const next = validateState({ ...data, matches: match ? data.matches.map(item => item.id === match.id ? clean : item) : [...data.matches, clean] });
        onSave(next, clean.id);
      } catch (caught) { setError(caught.message); }
    }}>
      <div className="form-grid"><label className="field">Spieltag-ID<input value={values.id} readOnly /></label><label className="field">Datum<input type="date" required value={values.date} onChange={event => field('date', event.target.value)} /></label></div>
      <label className="field">Spielort<input autoFocus required maxLength={160} placeholder="Sporthalle" value={values.location} onChange={event => field('location', event.target.value)} /></label>
      <label className="field">Gegner<input required maxLength={160} placeholder="Ein oder mehrere Teams" value={values.opponent} onChange={event => field('opponent', event.target.value)} /></label>
      <label className="field">Standard-km · Hin- und Rückfahrt<input type="number" min="0" step="0.01" required value={values.standardKm} onChange={event => field('standardKm', Number(event.target.value))} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>Abbrechen</button><button className="button primary"><Check size={17} />{match ? 'Speichern' : 'Spieltag anlegen'}</button></div>
    </form>
  </Modal>;
}

function RosterPicker({ data, matchId, onSave, onClose, onNewPlayer }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState([]);
  const totalsById = new Map(statistics(data).map(player => [player.id, player]));
  const present = new Set(data.entries.filter(entry => entry.matchId === matchId).map(entry => entry.playerId));
  const available = data.players.filter(player => !present.has(player.id));
  const filtered = available.filter(player => player.name.toLocaleLowerCase('de-DE').includes(query.toLocaleLowerCase('de-DE')));
  return <Modal title="Spieler auswählen" onClose={onClose}>
    <div className="search-box"><Search size={17} /><input autoFocus placeholder="Spieler suchen" aria-label="Spieler im Team suchen" value={query} onChange={event => setQuery(event.target.value)} /></div>
    <div className="picker-list">
      {filtered.map(player => { const stats = totalsById.get(player.id); return <label className="picker-row" key={player.id}><Avatar name={player.name} index={data.players.indexOf(player)} scoreSoll={stats.scoreSoll} scoreIst={stats.scoreIst} excluded={player.isExemptFromPoints} /><span>{player.name}</span><input type="checkbox" checked={selected.includes(player.id)} onChange={event => setSelected(current => event.target.checked ? [...current, player.id] : current.filter(id => id !== player.id))} /></label>; })}
      {!filtered.length && <p className="empty-copy">{available.length ? 'Keine Spieler gefunden.' : 'Alle Spieler sind bereits dabei.'}</p>}
    </div>
    <div className="picker-tools"><button className="text-button" onClick={onNewPlayer}><Plus size={16} />Neuen Spieler anlegen</button>{filtered.length > 0 && <button className="text-button" onClick={() => setSelected(current => [...new Set([...current, ...filtered.map(player => player.id)])])}><CheckCheck size={16} />Alle auswählen</button>}</div>
    <div className="modal-actions"><button className="button secondary" onClick={onClose}>Abbrechen</button><button className="button primary" disabled={!selected.length} onClick={() => {
      const next = selected.reduce((state, playerId) => addEntry(state, matchId, playerId), data);
      onSave(next);
    }}><Plus size={17} />{selected.length ? `${selected.length} hinzufügen` : 'Hinzufügen'}</button></div>
  </Modal>;
}

export default function App({ initialData, persist, cloudStatus, readOnly = false, onSignOut, onResetFinances } = {}) {
  const [initial] = useState(() => {
    const loaded = initialData ? { data: validateState(initialData), warning: '' } : loadData();
    return { ...loaded, needsJournalSave: !readOnly && loaded.data.financeJournal === undefined, data: readOnly ? loaded.data : initializeFinanceJournal(loaded.data) };
  });
  const [data, setData] = useState(initial.data);
  const [view, setView] = useState('matches');
  const [financeView, setFinanceView] = useState('expenses');
  const [selectedId, setSelectedId] = useState(initial.data.matches[0]?.id || null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [statsSort, setStatsSort] = useState({ field: 'name', direction: 'asc' });
  const [expandedPlayers, setExpandedPlayers] = useState([]);
  const [showDutyDetails, setShowDutyDetails] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState(initial.warning ? { text: initial.warning, error: true } : null);
  const [saveError, setSaveError] = useState(false);
  const fileInput = useRef(null);
  const baselineSaved = useRef(false);
  const match = data.matches.find(item => item.id === selectedId);
  const totals = statistics(data).map(player => ({ ...player, scoreIstCounted: player.scoreIst, scoreIst: player.contributionPoints })).sort((first, second) => {
    let comparison;
    if (statsSort.field === 'performance') {
      const firstPerformance = performanceRatio(first);
      const secondPerformance = performanceRatio(second);
      comparison = firstPerformance === secondPerformance ? 0 : firstPerformance === null ? -1 : secondPerformance === null ? 1 : firstPerformance - secondPerformance;
      if (comparison === 0) comparison = first.name.localeCompare(second.name, 'de-DE', { numeric: true });
    } else {
      const firstValue = first[statsSort.field];
      const secondValue = second[statsSort.field];
      comparison = typeof firstValue === 'string' ? firstValue.localeCompare(secondValue, 'de-DE', { numeric: true }) : firstValue - secondValue;
    }
    return statsSort.direction === 'asc' ? comparison : -comparison;
  });
  const totalsById = new Map(totals.map(player => [player.id, player]));
  const matchEntries = data.entries.filter(entry => entry.matchId === selectedId);
  const matchTarget = match ? matchFactor(data, match.id) : 0;
  const filteredEntries = matchEntries.filter(entry => {
    const player = data.players.find(item => item.id === entry.playerId);
    return player.name.toLocaleLowerCase('de-DE').includes(query.toLocaleLowerCase('de-DE')) && (filter === 'all' || (filter === 'played' && entry.played) || (filter === 'drivers' && entry.drove) || (filter === 'duties' && entry.ref1 + entry.ref2 + entry.table + (entry.lines || 0) + (entry.tablet || 0) + (entry.extra || 0) > 0));
  });
  useEffect(() => {
    if (!notice || notice.error) return;
    const timer = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!initial.needsJournalSave || baselineSaved.current) return;
    baselineSaved.current = true;
    commit(initial.data);
  }, [initial]);

  function commit(next, message, restoreJournal = false) {
    if (readOnly) return false;
    try {
      const validated = restoreJournal ? initializeFinanceJournal(next) : recordFinanceChanges(data, next);
      setData(validated);
      try {
        if (persist) persist(validated);
        else localStorage.setItem(STORAGE_KEY, JSON.stringify(validated));
        setSaveError(false);
        if (message) setNotice({ text: message });
      } catch {
        setSaveError(true);
        setNotice({ text: 'Lokale Speicherung nicht verfügbar. Bitte ein Backup exportieren, bevor du die Seite schließt.', error: true });
      }
      return true;
    } catch (caught) { setNotice({ text: caught.message, error: true }); return false; }
  }

  function changeEntry(playerId, patch) {
    try { commit(updateEntry(data, selectedId, playerId, patch)); } catch (caught) { setNotice({ text: caught.message, error: true }); }
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `tsb-herren-2-stats-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice({ text: 'Backup exportiert.' });
  }

  async function importData(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
      if (file.size > 5_000_000) throw new Error('Die Backup-Datei ist zu groß (maximal 5 MB).');
      const imported = validateState(JSON.parse(await file.text()));
      setDialog({ type: 'import', data: imported });
    } catch (caught) { setNotice({ text: caught instanceof SyntaxError ? 'Die Datei enthält kein gültiges JSON-Backup.' : caught.message, error: true }); }
  }

  function chooseMatch(id) { setSelectedId(id); setQuery(''); setFilter('all'); }
  const closeDialog = () => setDialog(null);
  const sum = field => totals.reduce((total, item) => total + item[field], 0);
  const totalSoll = sum('scoreSoll');
  const totalIst = sum('scoreIst');
  const eligiblePlayers = totals.filter(player => !player.isExemptFromPoints && (player.played > 0 || player.scoreIstCounted > 0));
  const playersBelowTarget = eligiblePlayers.filter(player => player.scoreIstCounted + 1e-9 < player.scoreSoll).length;
  const playersAtOrAboveTarget = eligiblePlayers.length - playersBelowTarget;
  const outstandingScore = totals.reduce((total, player) => total + Math.max(0, player.scoreSoll - player.scoreIstCounted), 0);
  const targetReachedPercent = eligiblePlayers.length ? playersAtOrAboveTarget / eligiblePlayers.length * 100 : 0;
  const beerEntries = data.beerEntries || [];
  const currentYear = new Date().getFullYear();
  const cratesThisYear = beerEntries.filter(entry => entry.date.startsWith(String(currentYear))).reduce((total, entry) => total + entry.crates, 0);
  const meckatzerUsed = meckatzerCratesUsed(beerEntries);
  const meckatzerRemaining = Math.max(0, MECKATZER_CRATES - meckatzerUsed);
  const sortedBeerEntries = [...beerEntries].sort((first, second) => second.date.localeCompare(first.date));
  const jerseys = jerseyOverview(data.players, JERSEYS);

  return <div className="app">
    <header className="topbar">
      <a className="brand" href="#" onClick={event => { event.preventDefault(); setView('matches'); }}><span className="brand-mark"><img src="/tsbLogoNeu-black.png" alt="TSB Ravensburg" /></span><span>H2 Stats</span></a>
      <nav className="main-nav" aria-label="Hauptnavigation"><button className={view === 'matches' ? 'active' : ''} onClick={() => { setView('matches'); setQuery(''); }}><CalendarDays size={18} />Spieltage</button><button className={view === 'team' ? 'active' : ''} onClick={() => { setView('team'); setQuery(''); }}><Users size={18} />Mannschaft</button><button className={view === 'expenses' ? 'active' : ''} onClick={() => setView('expenses')}><Euro size={18} />Finanzen</button><button className={view === 'vlw' ? 'active' : ''} aria-current={view === 'vlw' ? 'page' : undefined} onClick={() => setView('vlw')}><Search size={17} />VLW</button></nav>
      <div className="header-tools"><span className={`save-status ${saveError || cloudStatus === 'error' ? 'save-failed' : ''}`} role="status"><span />{readOnly ? 'Nur Lesen' : saveError || cloudStatus === 'error' ? 'Nicht gespeichert' : cloudStatus === 'saving' ? 'Wird gespeichert …' : cloudStatus === 'saved' ? 'Gemeinsam gespeichert' : 'Lokal gespeichert'}</span><div className="header-team-tools"><IconButton label="Teamleben" className={`teamlife-trigger ${view === 'teamlife' ? 'is-active' : ''}`} aria-current={view === 'teamlife' ? 'page' : undefined} onClick={() => setView('teamlife')}><Beer size={18} /></IconButton><IconButton label="Trikots" className={`teamlife-trigger ${view === 'jerseys' ? 'is-active' : ''}`} aria-current={view === 'jerseys' ? 'page' : undefined} onClick={() => setView('jerseys')}><Shirt size={18} /></IconButton></div><div className="backup-tools"><IconButton label="Backup importieren" disabled={readOnly} onClick={() => fileInput.current.click()}><ArrowUpFromLine size={18} /></IconButton><IconButton label="Backup exportieren" onClick={exportData}><ArrowDownToLine size={18} /></IconButton>{onSignOut && <IconButton label="Abmelden" disabled={cloudStatus === 'saving'} onClick={onSignOut}><LogOut size={18} /></IconButton>}<IconButton label="Konfiguration" onClick={() => setDialog({ type: 'settings' })}><Settings size={18} /></IconButton></div><input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={importData} /></div>
    </header>

    {view === 'matches' ? <div className="workspace">
      <aside className="sidebar">
        <div className="sidebar-title"><div><span className="eyebrow">DEIN TEAMKALENDER</span><h1>Spieltage<span className="count-badge">{data.matches.length}</span></h1></div><IconButton label="Neuer Spieltag" className="add-match-icon" disabled={readOnly} onClick={() => setDialog({ type: 'match' })}><Plus size={20} /></IconButton></div>
        <div className="match-list">{[...data.matches].sort((first, second) => first.date.localeCompare(second.date)).map(item => <button key={item.id} className={`match-item ${item.id === selectedId ? 'selected' : ''}`} onClick={() => chooseMatch(item.id)}><div className="match-date"><span>{new Date(`${item.date}T12:00:00`).getDate()}</span><small>{new Intl.DateTimeFormat('de-DE', { month: 'short' }).format(new Date(`${item.date}T12:00:00`)).replace('.', '')}</small></div><div className="match-item-info"><strong>{item.opponent}</strong><span>{item.location}</span><small>{item.id} <span>·</span> {new Date(`${item.date}T12:00:00`).getFullYear()}</small></div><ChevronRight size={16} /></button>)}</div>
        {!data.matches.length && <p className="empty-copy">Noch keine Spieltage.</p>}
        <button className="button sidebar-add" disabled={readOnly} onClick={() => setDialog({ type: 'match' })}><Plus size={17} />Spieltag anlegen</button>
        <div className="sidebar-bottom"><span className="local-label"><ShieldCheck size={14} />{persist ? 'Geschützter Mannschaftsspeicher' : 'Auf diesem Gerät gespeichert'}</span></div>
      </aside>
      <main className="main-content">
        {match ? <>
          <div className="breadcrumb">Spieltage <ChevronRight size={13} /><span>{match.id}</span></div>
          <div className="match-heading"><div><div className="date-kicker"><CalendarDays size={15} />{dateLabel(match.date)}</div><h2>{match.opponent}</h2><div className="match-meta"><span><MapPin size={16} />{match.location}</span><span className="meta-divider" /><span><Car size={16} />{number(match.standardKm)} km Standardstrecke</span></div></div><div className="heading-actions"><IconButton label="Spieltag bearbeiten" disabled={readOnly} onClick={() => setDialog({ type: 'match', match })}><Pencil size={18} /></IconButton><IconButton label="Spieltag löschen" className="danger-hover" disabled={readOnly} onClick={() => setDialog({ type: 'deleteMatch', match })}><Trash2 size={18} /></IconButton></div></div>
          <div className="match-summary">
            <div><span className="summary-icon yellow"><ClipboardList size={20} /></span><span><strong>{number(matchTarget)}<small> Pkt.</small></strong><span>Zielbeitrag je Teilnahme</span></span></div>
            <div><span className="summary-icon green"><Users size={20} /></span><span><strong>{matchEntries.filter(entry => entry.played).length}<small> / {matchEntries.length}</small></strong><span>Spieler auf dem Feld</span></span></div>
            <div><span className="summary-icon blue"><Car size={20} /></span><span><strong>{matchEntries.filter(entry => entry.drove).length}</strong><span>Fahrer</span></span></div>
            <div><span className="summary-icon coral"><MapPin size={20} /></span><span><strong>{number(matchEntries.reduce((total, entry) => total + entry.km, 0))}<small> km</small></strong><span>Gefahrene Strecke</span></span></div>
          </div>
          <section className="roster-section">
            <div className="section-heading"><div><h3>Aufstellung & Dienste <span className="count-badge">{matchEntries.length}</span></h3></div><button className="button primary" disabled={readOnly} onClick={() => setDialog({ type: 'roster' })}><Plus size={17} />Spieler hinzufügen</button></div>
            <div className="table-toolbar"><div className="search-box"><Search size={17} /><input placeholder="Spieler suchen …" aria-label="Aufstellung nach Spieler filtern" value={query} onChange={event => setQuery(event.target.value)} /></div><select aria-label="Einsätze filtern" value={filter} onChange={event => setFilter(event.target.value)}><option value="all">Alle Spieler</option><option value="played">Gespielt</option><option value="drivers">Fahrer</option><option value="duties">Mit Dienst</option></select><span className="roster-counter">{filteredEntries.length} Spieler</span></div>
            <div className="roster-table" role="table" aria-label="Aufstellung und Dienste">
              <div className="roster-table-head" role="row"><span role="columnheader">Spieler</span><span role="columnheader">Gespielt</span><span role="columnheader">Gefahren</span><span role="columnheader">Kilometer ↔</span><span role="columnheader">Dienst</span><span role="columnheader">Extra</span><span role="columnheader" aria-label="Aktionen" /></div>
              {filteredEntries.map(entry => {
                const player = data.players.find(item => item.id === entry.playerId);
                return <div className="roster-row" key={entry.playerId} role="row">
                  <div className="player-cell" role="cell"><Avatar name={player.name} index={data.players.indexOf(player)} scoreSoll={totalsById.get(player.id).scoreSoll} scoreIst={totalsById.get(player.id).scoreIst} excluded={player.isExemptFromPoints} /><div><strong>{player.name}</strong><span>{entry.played ? 'Im Einsatz' : 'Nicht gespielt'}</span></div></div>
                  <div className="roster-cell checkbox-cell" role="cell" data-label="Gespielt"><Toggle value={entry.played} disabled={readOnly} onChange={played => changeEntry(player.id, { played })} label={`${player.name}: Gespielt`} /></div>
                  <div className="roster-cell checkbox-cell" role="cell" data-label="Gefahren"><Toggle driver value={entry.drove} disabled={readOnly} onChange={drove => changeEntry(player.id, { drove })} label={`${player.name}: Gefahren`} /></div>
                  <div className="roster-cell km-cell" role="cell" data-label="Kilometer ↔"><div className="km-input"><NumericInput value={entry.km} disabled={readOnly || !entry.drove} label={`${player.name}: Kilometer hin und zurück`} onChange={km => changeEntry(player.id, { km })} /><span>km</span></div></div>
                  <div className="roster-cell duty-cell" role="cell" data-label="Dienst"><DutySelect entry={entry} name={player.name} disabled={readOnly} onChange={patch => changeEntry(player.id, patch)} /></div>
                  <div className="roster-cell extra-cell" role="cell" data-label="Extra"><div className="extra-fields"><div className="extra-input"><NumericInput value={entry.extra || 0} disabled={readOnly} integer label={`${player.name}: Extra-Punkte`} onChange={extra => changeEntry(player.id, { extra })} /></div><input className="extra-description" type="text" placeholder="Anlass" aria-label={`${player.name}: Extra-Beschreibung`} value={entry.extraDescription || ''} disabled={readOnly} onChange={event => changeEntry(player.id, { extraDescription: event.target.value })} /></div></div>
                  <div className="remove-cell" role="cell"><IconButton label={`${player.name} aus Spieltag entfernen`} className="danger-hover" disabled={readOnly} onClick={() => setDialog({ type: 'removeEntry', player })}><X size={16} /></IconButton></div>
                </div>;
              })}
              {!filteredEntries.length && <div className="empty-state"><Users size={30} /><h4>{matchEntries.length ? 'Keine passenden Spieler' : 'Wer ist dabei?'}</h4>{!matchEntries.length && <button className="button secondary" disabled={readOnly} onClick={() => setDialog({ type: 'roster' })}><Plus size={16} />Spieler auswählen</button>}{matchEntries.length > 0 && <button className="text-button" onClick={() => { setQuery(''); setFilter('all'); }}>Filter zurücksetzen</button>}</div>}
            </div>
            <div className="roster-footer"><span><CheckCheck size={15} />{match.id} · {shortDate(match.date)}</span><span>{euro(matchEntries.reduce((total, entry) => total + entry.km, 0) * data.rate)} Fahrtkostenerstattung</span></div>
          </section>
          <Expenses key={match.id} data={data} matchId={match.id} readOnly={readOnly} onAdd={() => setDialog({ type: 'expense', matchId: match.id })} onEdit={(expense, action) => setDialog({ type: action === 'reimburse' ? 'reimburse' : 'expense', expense })} onDelete={expense => setDialog({ type: 'deleteExpense', expense })} onHistory={expense => setDialog({ type: 'financeHistory', kind: 'expense', item: expense })} />
          <Expenses key={`income-${match.id}`} kind="income" data={data} matchId={match.id} readOnly={readOnly} onAdd={() => setDialog({ type: 'income', matchId: match.id })} onEdit={income => setDialog({ type: 'income', income })} onDelete={income => setDialog({ type: 'deleteIncome', income })} onHistory={income => setDialog({ type: 'financeHistory', kind: 'income', item: income })} />
          <div className="match-bottom"><span className="tiny-label">MANNSCHAFTSBILANZ</span><button className="text-button" onClick={() => { setView('team'); setQuery(''); }}>Zur Gesamtübersicht <ChevronRight size={16} /></button></div>
        </> : <div className="empty-state page-empty"><CalendarDays size={40} /><h2>Dein erster Spieltag</h2><button className="button primary" disabled={readOnly} onClick={() => setDialog({ type: 'match' })}><Plus size={17} />Spieltag anlegen</button></div>}
      </main>
    </div> : view === 'teamlife' ? <main className="team-page teamlife-page">
      <div className="breadcrumb"><button type="button" className="text-button" onClick={() => setView('matches')}>Spieltage</button><ChevronRight size={13} /><span>Teamleben</span></div>
      <div className="team-heading"><div><span className="eyebrow">ABSEITS DER MANNSCHAFTSKASSE</span><h1>Teamleben</h1><p>Getränke fürs Team</p></div><button className="button primary" disabled={readOnly} onClick={() => setDialog({ type: 'beerEntry' })}><Plus size={17} />Kiste eintragen</button></div>
      <section className="beer-summary beer-year-summary" aria-label="Bierkisten dieses Jahr"><Beer size={19} /><div><strong>{cratesThisYear}</strong><span>{cratesThisYear === 1 ? 'Kiste dieses Jahr' : 'Kisten dieses Jahr'}</span></div><small>{currentYear}</small></section>
      <section className="beer-summary beer-sponsor-summary" aria-label="Meckatzer Kistenbestand"><Beer size={19} /><div><strong>{meckatzerUsed} / {MECKATZER_CRATES}</strong><span>Meckatzer-Kisten verwendet</span></div><small>{meckatzerRemaining} {meckatzerRemaining === 1 ? 'Kiste' : 'Kisten'} übrig{meckatzerUsed > MECKATZER_CRATES && ` · ${meckatzerUsed - MECKATZER_CRATES} über dem Bestand erfasst`}</small></section>
      <section className="beer-history" aria-label="Bierliste"><h2>Zuletzt gebracht <span>{beerEntries.length}</span></h2>
        {sortedBeerEntries.length ? <div className="beer-list">{sortedBeerEntries.map(entry => {
          const sponsor = beerSponsor(data, entry);
          return <article className="beer-entry" key={entry.id}><div className="beer-entry-date"><strong>{new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: 'short' }).format(new Date(`${entry.date}T12:00:00`)).replace('.', '')}</strong><span>{new Date(`${entry.date}T12:00:00`).getFullYear()}</span></div><div className="beer-entry-details"><strong>{sponsor}</strong>{entry.note && <span>{entry.note}</span>}</div><span className="beer-entry-quantity">{entry.crates} {entry.crates === 1 ? 'Kiste' : 'Kisten'}</span><div className="beer-entry-actions"><IconButton label={`Biereintrag von ${sponsor} bearbeiten`} disabled={readOnly} onClick={() => setDialog({ type: 'beerEntry', entry })}><Pencil size={15} /></IconButton><IconButton label={`Biereintrag von ${sponsor} löschen`} className="danger-hover" disabled={readOnly} onClick={() => setDialog({ type: 'deleteBeerEntry', entry, playerName: sponsor })}><Trash2 size={15} /></IconButton></div></article>;
        })}</div> : <div className="beer-empty"><Beer size={26} /><p>Noch keine Kiste eingetragen.</p>{!readOnly && <button className="text-button" onClick={() => setDialog({ type: 'beerEntry' })}><Plus size={15} />Ersten Eintrag hinzufügen</button>}</div>}
      </section>
    </main> : view === 'jerseys' ? <main className="team-page teamlife-page">
      <div className="breadcrumb"><button type="button" className="text-button" onClick={() => setView('matches')}>Spieltage</button><ChevronRight size={13} /><span>Trikots</span></div>
      <div className="team-heading"><div><span className="eyebrow">MANNSCHAFT</span><h1>Trikots</h1><p>Trikotnummern und Zahlungen im Überblick</p></div></div>
      <section className="beer-summary" aria-label="Bezahlte Trikots"><Euro size={19} /><div><strong>{euro(jerseys.paidTotal)}</strong><span>Bezahlt · 35 € pro Trikot</span></div></section>
      <section className="beer-history" aria-label="Alle Trikots"><h2>Alle Trikots <span>{jerseys.jerseys.length}</span></h2>
        {jerseys.jerseys.length ? <ul className="jersey-inventory">{jerseys.jerseys.map(jersey => <li key={jersey.number} className={jersey.owners.length ? jersey.owners.every(owner => owner.jerseyPaid) ? 'is-assigned' : 'is-unpaid' : ''}><strong>{jersey.number}</strong><div className="jersey-info"><span>{jersey.owners.length ? jersey.owners.map(owner => owner.name).join(', ') : 'Frei'}{!jersey.configured && ' (nicht in Konfiguration)'}</span>{(jersey.size || jersey.libero) && <small>{[jersey.size, jersey.libero && 'Libero'].filter(Boolean).join(' · ')}</small>}</div></li>)}</ul> : <p className="empty-copy">Keine Trikots in der Konfiguration.</p>}
      </section>
      <section className="beer-history" aria-label="Trikotliste"><h2>Spieler <span>{jerseys.players.length}</span></h2>
        {jerseys.players.length ? <ul className="jersey-list">{jerseys.players.map(player => <JerseyRow key={player.id} player={player} players={data.players} readOnly={readOnly} onChange={patch => commit({ ...data, players: data.players.map(item => item.id === player.id ? { ...item, ...patch } : item) })} onRevertPayment={() => setDialog({ type: 'revertJerseyPayment', player })} />)}</ul> : <p className="empty-copy">Noch keine Spieler angelegt.</p>}
      </section>
    </main> : view === 'vlw' ? <VlwBrowser readOnly={readOnly} /> : view === 'expenses' ? <main className="team-page expenses-page">
      <div className="breadcrumb">Dein Team <ChevronRight size={13} /><span>Finanzen</span></div>
      <div className="team-heading"><div><span className="eyebrow">MANNSCHAFTSFINANZEN</span><h1>Mannschaftskasse</h1></div><button className="button secondary danger-hover" title={!onResetFinances ? 'Nur mit Admin-Anmeldung verfügbar' : 'Verlauf löschen und Kasse auf 0 setzen'} disabled={readOnly || !onResetFinances || cloudStatus === 'saving' || cloudStatus === 'error'} onClick={() => setDialog({ type: 'resetFinances' })}><Trash2 size={17} />Kasse zurücksetzen</button></div>
      <TreasurySummary data={data} />
      <div className="finance-tabs" role="tablist" aria-label="Finanzbuchungen"><button id="expenses-tab" role="tab" aria-selected={financeView === 'expenses'} aria-controls="finance-panel" onClick={() => setFinanceView('expenses')}><ArrowUp size={16} />Ausgaben</button><button id="incomes-tab" role="tab" aria-selected={financeView === 'incomes'} aria-controls="finance-panel" onClick={() => setFinanceView('incomes')}><ArrowDown size={16} />Einnahmen</button><button id="history-tab" role="tab" aria-selected={financeView === 'history'} aria-controls="finance-panel" onClick={() => setFinanceView('history')}><History size={16} />Verlauf</button></div>
      <div id="finance-panel" role="tabpanel" aria-labelledby={financeView === 'expenses' ? 'expenses-tab' : financeView === 'incomes' ? 'incomes-tab' : 'history-tab'}>
        {financeView === 'history' ? <FinanceJournal data={data} /> : financeView === 'expenses' ? <Expenses key="expenses" data={data} readOnly={readOnly} onAdd={() => setDialog({ type: 'expense' })} onEdit={(expense, action) => setDialog({ type: action === 'reimburse' ? 'reimburse' : 'expense', expense })} onDelete={expense => setDialog({ type: 'deleteExpense', expense })} onHistory={expense => setDialog({ type: 'financeHistory', kind: 'expense', item: expense })} /> : <Expenses key="incomes" kind="income" data={data} readOnly={readOnly} onAdd={() => setDialog({ type: 'income' })} onEdit={income => setDialog({ type: 'income', income })} onDelete={income => setDialog({ type: 'deleteIncome', income })} onHistory={income => setDialog({ type: 'financeHistory', kind: 'income', item: income })} />}
      </div>
    </main> : <main className="team-page">
      <div className="breadcrumb">Dein Team <ChevronRight size={13} /><span>Mannschaft</span></div>
      <div className="team-heading"><div><span className="eyebrow">ZUSAMMEN IM EINSATZ</span><h1>Mannschaft</h1><p>{data.players.length} Spieler · {data.matches.length} Spieltage</p></div><button className="button primary" disabled={readOnly} onClick={() => setDialog({ type: 'player' })}><Plus size={17} />Spieler anlegen</button></div>
      <div className="team-summary"><div><span>Gespielte Einsätze</span><strong>{sum('played')}</strong></div><div><span>Gefahrene Kilometer</span><strong>{number(sum('km'))}<small> km</small></strong></div><div><span>Übernommene Dienste</span><strong>{sum('ref1') + sum('ref2') + sum('table') + sum('lines') + sum('tablet')}</strong></div><div><span>Fahrtkostenerstattung</span><strong>{euro(sum('reimbursement'))}</strong></div></div>
      <section className="score-overview" aria-label="Gesamt-Punktebilanz">
        <div className="score-overview-heading"><span className="eyebrow">INDIVIDUELLER AUSGLEICH</span><strong>Wie ausgewogen ist das Team?</strong></div>
        <div className="score-overview-values"><div className="score-overview-metric score-metric-behind"><span>Unter Ziel</span><strong>{playersBelowTarget}<small> Spieler</small></strong></div><div className="score-overview-metric score-metric-reached"><span>Ziel erreicht</span><strong>{playersAtOrAboveTarget}<small> Spieler</small></strong></div><div className="score-overview-metric"><span>Offener Ausgleich</span><strong>{number(outstandingScore)}<small> Pkt.</small></strong></div></div>
        <div className="score-overview-progress"><div><span>Spieler im oder über Ziel</span><strong>{number(targetReachedPercent)}%</strong></div><div className="score-progress-track" role="progressbar" aria-label="Spieler im oder über Ziel" aria-valuemin="0" aria-valuemax="100" aria-valuenow={targetReachedPercent}><span style={{ width: `${targetReachedPercent}%` }} /></div></div>
      </section>
      <div className="team-section-heading"><h3>Die Mannschaftsbilanz</h3></div>
      <div className="table-toolbar"><div className="search-box"><Search size={17} /><input placeholder="Spieler suchen …" aria-label="Mannschaft nach Spieler filtern" value={query} onChange={event => setQuery(event.target.value)} /></div><span className="roster-counter">Alle Spieltage</span></div>
      <div className="stats-scroll"><table className={`stats-table ${showDutyDetails ? 'show-duty-details' : ''}`}><thead><tr>
        {[['name', 'Spieler'], ['played', 'Gespielt'], ['drove', 'Fahrtage'], ['km', 'Kilometer'], ...dutyOptions, ['extra', 'Extra']].map(([field, label]) => <SortHeader key={field} field={field} sortField={field === 'name' ? 'performance' : field} sortLabel={field === 'name' ? 'Spieler nach Icon-Färbung' : label} label={label} sort={statsSort} onSort={setStatsSort} />)}
        <SortHeader field="scoreSoll" label="Zielbeitrag" sort={statsSort} onSort={setStatsSort} className="score-column score-column-soll"><ScoreHelp label="Zielbeitrag erklären" text="Dein anteiliger Teamaufwand. Dienste, Fahren und Extra-Punkte werden nach SOLL-Faktor auf die Teilnehmenden verteilt." /></SortHeader>
        <SortHeader field="contributionPoints" label="Beitrag" sort={statsSort} onSort={setStatsSort} className="score-column score-column-ist"><ScoreHelp label="Beitrag erklären" text="Erfasste Punkte aus Diensten. Bei Spielern außerhalb der Wertung werden sie angezeigt, aber nicht ins gewertete IST oder SOLL übernommen." /><IconButton className={`contribution-details-toggle ${showDutyDetails ? 'is-open' : ''}`} label={showDutyDetails ? 'Dienst- und Extra-Details ausblenden' : 'Dienst- und Extra-Details einblenden'} aria-expanded={showDutyDetails} onClick={() => setShowDutyDetails(current => !current)}><ChevronDown size={15} /></IconButton></SortHeader>
        <SortHeader field="reimbursement" label="Erstattung" sort={statsSort} onSort={setStatsSort} /><th scope="col" aria-label="Aktionen" />
      </tr></thead><tbody>{totals.filter(player => player.name.toLocaleLowerCase('de-DE').includes(query.toLocaleLowerCase('de-DE'))).flatMap(player => { const expanded = expandedPlayers.includes(player.id); const breakdown = expanded ? playerMatchBreakdown(data, player.id) : []; return [<tr key={player.id}><td><div className="player-cell"><button type="button" className={`player-expand ${expanded ? 'is-open' : ''}`} aria-expanded={expanded} aria-label={`Spieltage von ${player.name}${player.isExemptFromPoints ? ', außerhalb der Wertung' : ''} ${expanded ? 'ausblenden' : 'anzeigen'}`} onClick={() => setExpandedPlayers(current => current.includes(player.id) ? current.filter(id => id !== player.id) : [...current, player.id])}><Avatar name={player.name} index={data.players.findIndex(item => item.id === player.id)} scoreSoll={player.scoreSoll} scoreIst={player.scoreIst} excluded={player.isExemptFromPoints} /><strong>{player.name}</strong><ChevronDown size={15} className="player-expand-icon" /></button></div></td><td><span className="played-stat">{player.played}</span></td><td>{player.drove}</td><td>{number(player.km)}<span className="unit"> km</span></td>{dutyOptions.map(([field]) => <td key={field}>{player[field]}</td>)}<td>{player.extra}</td><td className="score-cell score-column-soll">{number(player.scoreSoll)}</td><td className="score-cell score-column-ist">{number(player.scoreIst)}</td><td className="money-cell">{euro(player.reimbursement)}</td><td><div className="row-actions"><IconButton label={`${player.name} bearbeiten`} disabled={readOnly} onClick={() => setDialog({ type: 'player', player })}><Pencil size={15} /></IconButton><IconButton label={`${player.name} löschen`} className="danger-hover" disabled={readOnly} onClick={() => setDialog({ type: 'deletePlayer', player })}><Trash2 size={15} /></IconButton></div></td></tr>, expanded && <tr key={`${player.id}-details`} className="player-breakdown-row"><td colSpan={14}>{breakdown.length ? <div className="player-breakdown"><div className="player-breakdown-head"><span>Spieltag</span><span>Status</span><span>{player.isExemptFromPoints ? 'Zielbeitrag' : 'Zielbeitrag'}</span><span>{player.isExemptFromPoints ? 'Beitrag (Info)' : 'Beitrag'}</span><span>{player.isExemptFromPoints ? ' ' : 'Differenz'}</span></div>{breakdown.map(row => <div className="player-breakdown-item" key={row.matchId}><span><strong>{row.opponent}</strong><small>{row.matchId} · {shortDate(row.date)}</small></span><span>{row.played ? 'Gespielt' : 'Nicht gespielt'}</span><span>{player.isExemptFromPoints ? '—' : number(row.zielbeitrag)}</span><span>{number(player.isExemptFromPoints ? row.infoBeitrag : row.beitrag)}</span><span className={player.isExemptFromPoints ? '' : row.beitrag - row.zielbeitrag < -1e-9 ? 'breakdown-behind' : row.beitrag - row.zielbeitrag > 1e-9 ? 'breakdown-ahead' : ''}>{player.isExemptFromPoints ? '—' : `${row.beitrag - row.zielbeitrag > 1e-9 ? '+' : ''}${number(row.beitrag - row.zielbeitrag)}`}</span></div>)}</div> : <p className="empty-copy">Noch keine Spieltage für {player.name}.</p>}</td></tr>]; })}</tbody><tfoot><tr><td>Gesamt</td><td>{sum('played')}</td><td>{sum('drove')}</td><td>{number(sum('km'))} km</td>{dutyOptions.map(([field]) => <td key={field}>{sum(field)}</td>)}<td>{sum('extra')}</td><td className="score-column-soll">{number(totalSoll)}</td><td className="score-column-ist">{number(totalIst)}</td><td>{euro(sum('reimbursement'))}</td><td /></tr></tfoot></table></div>
      {!data.players.length && <div className="empty-state"><Users size={32} /><h4>Deine Mannschaft beginnt hier</h4><button className="button secondary" disabled={readOnly} onClick={() => setDialog({ type: 'player' })}><Plus size={17} />Spieler anlegen</button></div>}
    </main>}
    <footer className="app-footer"><span>TSB Herren 2 Stats</span><span>Dein Team. Euer Spiel.</span><span>Volleyball · Teamorganisation</span></footer>
    {notice && <div className={`toast ${notice.error ? 'toast-error' : ''}`} role={notice.error ? 'alert' : 'status'}>{!notice.error && <Check size={18} />}<span>{notice.text}</span><IconButton label="Meldung schließen" onClick={() => setNotice(null)}><X size={16} /></IconButton></div>}
    {dialog?.type === 'settings' && <Modal title="Konfiguration" onClose={closeDialog}>
      <section className="settings-section"><h3>Fahrtkosten</h3><label className="settings-row"><span>Euro pro Kilometer</span><NumericInput value={data.rate} disabled={readOnly} decimalPlaces={2} label="Euro pro Kilometer" onChange={rate => commit({ ...data, rate })} /></label></section>
      <section className="settings-section"><h3>Punkte je Aufgabe</h3>{[...dutyOptions, ['drive', 'Fahren']].map(([field, label]) => <label className="settings-row" key={field}><span>{label}</span><NumericInput value={dutyPoints(data)[field]} disabled={readOnly} label={`${label}: Punkte`} onChange={value => commit({ ...data, dutyPoints: { ...dutyPoints(data), [field]: value } })} /></label>)}</section>
      <section className="settings-section"><h3>Deckel</h3><label className="settings-row"><span>Linien-Punkte gesamt</span><NumericInput value={data.linePointsCap ?? DEFAULT_LINE_POINTS_CAP} disabled={readOnly} label="Deckel für Linien-Punkte pro Spieltag" onChange={linePointsCap => commit({ ...data, linePointsCap })} /></label></section>
      <div className="modal-actions"><button type="button" className="button primary" onClick={closeDialog}><Check size={17} />Fertig</button></div>
    </Modal>}
    {dialog?.type === 'beerEntry' && <BeerEntryForm key={dialog.entry?.id || 'new-beer-entry'} data={data} entry={dialog.entry} onClose={closeDialog} onSave={next => { if (commit(next, dialog.entry ? 'Biereintrag aktualisiert.' : 'Kiste eingetragen.')) closeDialog(); }} />}
    {dialog?.type === 'deleteBeerEntry' && <Modal title="Biereintrag löschen?" onClose={closeDialog}><p className="confirm-copy">Der Eintrag von {dialog.playerName} wird endgültig gelöscht.</p><div className="modal-actions"><button type="button" className="button secondary" onClick={closeDialog}>Abbrechen</button><button type="button" className="button danger" disabled={readOnly} onClick={() => { if (commit({ ...data, beerEntries: beerEntries.filter(entry => entry.id !== dialog.entry.id) }, 'Biereintrag gelöscht.')) closeDialog(); }}><Trash2 size={16} />Endgültig löschen</button></div></Modal>}
    {dialog?.type === 'revertJerseyPayment' && <Modal title="Trikotzahlung zurücksetzen?" onClose={closeDialog}><p className="confirm-copy">Die Zahlung von {dialog.player.name} wird wieder als offen markiert. Die bezahlte Gesamtsumme verringert sich um {euro(Math.max(1, parseJerseyNumbers(dialog.player.jerseyNumber).length) * 35)}.</p><div className="modal-actions"><button type="button" className="button secondary" autoFocus onClick={closeDialog}>Abbrechen</button><button type="button" className="button danger" disabled={readOnly} onClick={() => { if (commit({ ...data, players: data.players.map(player => player.id === dialog.player.id ? { ...player, jerseyPaid: false } : player) }, 'Trikotzahlung zurückgesetzt.')) closeDialog(); }}>Zahlung zurücksetzen</button></div></Modal>}
    {dialog?.type === 'player' && <PlayerForm key={dialog.player?.id || 'new'} data={data} player={dialog.player} fromRoster={dialog.fromRoster} onClose={closeDialog} onSave={(next, playerId) => {
      const final = playerId ? addEntry(next, selectedId, playerId) : next;
      if (commit(final, dialog.player ? 'Spieler aktualisiert.' : 'Spieler angelegt.')) closeDialog();
    }} />}
    {dialog?.type === 'match' && <MatchForm data={data} match={dialog.match} onClose={closeDialog} onSave={(next, id) => { if (commit(next, 'Spieltag gespeichert.')) { chooseMatch(id); closeDialog(); } }} />}
    {dialog?.type === 'expense' && <Modal title={dialog.expense ? 'Ausgabe bearbeiten' : 'Neue Ausgabe'} onClose={closeDialog}><ExpenseForm data={data} expense={dialog.expense} matchId={dialog.matchId} onClose={closeDialog} onSave={next => { if (commit(next, 'Ausgabe gespeichert.')) closeDialog(); }} /></Modal>}
    {dialog?.type === 'reimburse' && <Modal title="Aus Kasse erstatten" onClose={closeDialog}><ReimbursementForm data={data} expense={dialog.expense} onClose={closeDialog} onSave={next => { if (commit(next, 'Erstattung gebucht.')) closeDialog(); }} /></Modal>}
    {dialog?.type === 'income' && <Modal title={dialog.income ? 'Einnahme bearbeiten' : 'Neue Einnahme'} onClose={closeDialog}><ExpenseForm kind="income" data={data} expense={dialog.income} matchId={dialog.matchId} onClose={closeDialog} onSave={next => { if (commit(next, 'Einnahme gespeichert.')) closeDialog(); }} /></Modal>}
    {dialog?.type === 'resetFinances' && <ResetFinanceDialog onClose={closeDialog} onBackup={exportData} onReset={async password => {
      if (readOnly || !onResetFinances) throw new Error('Nur der angemeldete Admin darf die Kasse zurücksetzen.');
      const next = resetFinances(data);
      await onResetFinances(password, next);
      setData(next);
      closeDialog();
      setNotice({ text: 'Verlauf gelöscht und Kasse auf 0 gesetzt.' });
    }} />}
    {dialog?.type === 'financeHistory' && <Modal wide title={`Verlauf: ${dialog.item.description}`} onClose={closeDialog}><FinanceJournal data={data} entity={{ kind: dialog.kind, id: dialog.item.id }} /></Modal>}
    {dialog?.type === 'deleteIncome' && <Modal title="Einnahme löschen?" onClose={closeDialog}><p className="confirm-copy">{dialog.income.description} wird endgültig gelöscht. Der Mannschaftskassenstand wird entsprechend reduziert.</p><div className="modal-actions"><button className="button secondary" onClick={closeDialog}>Abbrechen</button><button className="button danger" disabled={readOnly} onClick={() => { if (commit({ ...data, incomes: data.incomes.filter(income => income.id !== dialog.income.id) }, 'Einnahme gelöscht.')) closeDialog(); }}><Trash2 size={16} />Endgültig löschen</button></div></Modal>}
    {dialog?.type === 'deleteExpense' && <Modal title="Ausgabe löschen?" onClose={closeDialog}><p className="confirm-copy">{dialog.expense.description} wird endgültig gelöscht.</p><div className="modal-actions"><button className="button secondary" onClick={closeDialog}>Abbrechen</button><button className="button danger" disabled={readOnly} onClick={() => { if (commit({ ...data, expenses: data.expenses.filter(expense => expense.id !== dialog.expense.id) }, 'Ausgabe gelöscht.')) closeDialog(); }}><Trash2 size={16} />Endgültig löschen</button></div></Modal>}
    {dialog?.type === 'roster' && <RosterPicker data={data} matchId={selectedId} onClose={closeDialog} onNewPlayer={() => setDialog({ type: 'player', fromRoster: true })} onSave={next => { if (commit(next, 'Aufstellung ergänzt.')) closeDialog(); }} />}
    {['deletePlayer', 'deleteMatch', 'removeEntry'].includes(dialog?.type) && <Modal title={dialog.type === 'deletePlayer' ? 'Spieler löschen?' : dialog.type === 'deleteMatch' ? 'Spieltag löschen?' : 'Spieler entfernen?'} onClose={closeDialog}><p className="confirm-copy">{dialog.type === 'deletePlayer' ? `${dialog.player.name} und alle zugehörigen Einsätze werden endgültig gelöscht.` : dialog.type === 'deleteMatch' ? `${dialog.match.id} gegen ${dialog.match.opponent} und alle zugehörigen Einsätze werden endgültig gelöscht. Ausgaben und Einnahmen bleiben ohne Spieltagsbezug erhalten.` : `Der Eintrag von ${dialog.player.name} für ${selectedId} wird gelöscht. Der Spieler bleibt in der Mannschaft.`}</p><div className="modal-actions"><button className="button secondary" onClick={closeDialog}>Abbrechen</button><button className="button danger" onClick={() => {
      if (dialog.type === 'deletePlayer' && data.expenses?.some(expense => expense.paidByPlayerId === dialog.player.id)) {
        closeDialog();
        setNotice({ text: 'Dieser Spieler ist mit Ausgaben verknüpft. Bitte zuerst die Ausgaben einem anderen Spieler oder der Mannschaftskasse zuordnen.', error: true });
        return;
      }
      if (dialog.type === 'deletePlayer' && beerEntries.some(entry => (entry.sponsorId ?? entry.playerId) === dialog.player.id)) {
        closeDialog();
        setNotice({ text: 'Dieser Spieler ist mit Biereinträgen verknüpft. Bitte zuerst die Einträge im Teamleben bearbeiten oder löschen.', error: true });
        return;
      }
      const next = dialog.type === 'deletePlayer' ? removePlayer(data, dialog.player.id) : dialog.type === 'deleteMatch' ? { ...data, matches: data.matches.filter(item => item.id !== dialog.match.id), entries: data.entries.filter(entry => entry.matchId !== dialog.match.id) } : { ...data, entries: data.entries.filter(entry => !(entry.playerId === dialog.player.id && entry.matchId === selectedId)) };
      if (dialog.type === 'deleteMatch' && data.expenses) next.expenses = data.expenses.map(expense => expense.matchId === dialog.match.id ? { ...expense, matchId: null } : expense);
      if (dialog.type === 'deleteMatch' && data.incomes) next.incomes = data.incomes.map(income => income.matchId === dialog.match.id ? { ...income, matchId: null } : income);
      if (commit(next, 'Eintrag gelöscht.')) { if (dialog.type === 'deleteMatch') chooseMatch(next.matches[0]?.id || null); closeDialog(); }
    }}><Trash2 size={16} />{dialog.type === 'removeEntry' ? 'Entfernen' : 'Endgültig löschen'}</button></div></Modal>}
    {dialog?.type === 'import' && <Modal title="Backup wiederherstellen?" onClose={closeDialog}><p className="confirm-copy">{dialog.data.players.length} Spieler, {dialog.data.matches.length} Spieltage, {dialog.data.entries.length} Einsätze, {dialog.data.expenses?.length || 0} Ausgaben und {dialog.data.incomes?.length || 0} Einnahmen werden geladen. Die aktuellen Daten einschließlich Mannschaftskasse und Verlauf werden vollständig ersetzt.</p><div className="modal-actions"><button className="button secondary" onClick={closeDialog}>Abbrechen</button><button className="button primary" onClick={() => { if (commit(dialog.data, 'Backup wiederhergestellt.', true)) { chooseMatch(dialog.data.matches[0]?.id || null); setView('matches'); closeDialog(); } }}><ArrowUpFromLine size={16} />Wiederherstellen</button></div></Modal>}
  </div>;
}