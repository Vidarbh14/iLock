'use client';

import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Lock,
  KeyRound,
  Moon,
  Monitor,
  Activity,
  Copy,
  Check,
  RotateCcw,
  Eye,
  EyeOff,
  Smartphone,
  ChevronDown,
  ChevronUp,
  Play,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';

interface ShortcutItem {
  id: string;
  title: string;
  phrase: string;
  action: string;
  icon: string;
  description: string;
  url: string;
}

export function SiriIntegrationCard() {
  const [key, setKey] = useState<string>('');
  const [shortcuts, setShortcuts] = useState<ShortcutItem[]>([]);
  const [deviceName, setDeviceName] = useState<string>('Windows PC');
  const [showKey, setShowKey] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ id: string; message: string; success: boolean } | null>(null);
  const [isRotating, setIsRotating] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    async function fetchSiriData() {
      try {
        const res = await fetch('/api/siri/keys');
        if (res.ok) {
          const data = await res.json();
          if (data.key) {
            setKey(data.key);
            setShortcuts(data.shortcuts || []);
            if (data.deviceName) setDeviceName(data.deviceName);
          }
        }
      } catch (err) {
        console.error('Failed to load Siri shortcut keys:', err);
      } finally {
        setIsLoading(false);
      }
    }
    fetchSiriData();
  }, []);

  const handleCopyKey = () => {
    if (!key) return;
    navigator.clipboard.writeText(key);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  const handleCopyUrl = (id: string, url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleRotateKey = async () => {
    if (!window.confirm('Are you sure you want to rotate your Siri Key? Existing shortcuts on your iPhone will need to be updated with the new key.')) {
      return;
    }
    setIsRotating(true);
    try {
      const res = await fetch('/api/siri/keys', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setKey(data.key);
        setShortcuts(data.shortcuts || []);
      }
    } catch (err) {
      console.error('Failed to rotate Siri key:', err);
    } finally {
      setIsRotating(false);
    }
  };

  const handleTestShortcut = async (item: ShortcutItem) => {
    setTestingId(item.id);
    setTestResult(null);
    try {
      const res = await fetch(item.url);
      let message = '';
      let success = res.ok;
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        message = data.message || (data.success ? 'Command dispatched successfully' : 'Command failed');
        success = Boolean(data.success);
      } else {
        message = (await res.text()).trim();
      }
      setTestResult({
        id: item.id,
        message: message || 'Executed successfully',
        success,
      });
    } catch (err: any) {
      setTestResult({
        id: item.id,
        message: err.message || 'Network request failed',
        success: false,
      });
    } finally {
      setTestingId(null);
    }
  };

  const renderIcon = (iconName: string) => {
    switch (iconName) {
      case 'Lock':
        return <Lock className="w-4 h-4 text-emerald-400" />;
      case 'KeyRound':
        return <KeyRound className="w-4 h-4 text-cyan-400" />;
      case 'Moon':
        return <Moon className="w-4 h-4 text-indigo-400" />;
      case 'Monitor':
        return <Monitor className="w-4 h-4 text-purple-400" />;
      case 'Activity':
        return <Activity className="w-4 h-4 text-amber-400" />;
      default:
        return <Sparkles className="w-4 h-4 text-cyan-400" />;
    }
  };

  if (isLoading) {
    return (
      <div className="glass-card p-6 rounded-3xl border border-cyber-border flex items-center justify-center gap-3 text-slate-400 py-12">
        <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
        <span className="text-sm font-mono">Loading Siri Shortcuts integration...</span>
      </div>
    );
  }

  return (
    <div className="glass-card p-4 sm:p-6 rounded-3xl border border-cyber-border space-y-5 relative">
      {/* Background glow accent */}
      <div className="absolute -top-16 -right-16 w-48 h-48 bg-gradient-to-br from-indigo-500/10 via-purple-500/10 to-pink-500/10 rounded-full blur-2xl pointer-events-none" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-tr from-purple-600/30 to-indigo-500/20 border border-purple-500/30 flex items-center justify-center text-purple-300 shadow-[0_0_20px_rgba(168,85,247,0.2)] shrink-0">
            <Sparkles className="w-5 h-5 sm:w-6 sm:h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-slate-100">Apple Siri & Shortcuts</h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono tracking-wider uppercase bg-purple-500/15 border border-purple-500/30 text-purple-300">
                iPhone Ready
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Control <span className="text-cyan-400 font-medium">{deviceName}</span> using Siri voice commands.
            </p>
          </div>
        </div>

        <button
          onClick={() => setShowGuide(!showGuide)}
          className="flex items-center gap-1.5 text-xs text-indigo-400 hover:text-indigo-300 font-mono transition-colors self-start sm:self-auto bg-indigo-500/10 hover:bg-indigo-500/20 px-3 py-1.5 rounded-xl border border-indigo-500/20"
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>{showGuide ? 'Hide Setup Guide' : '60-Second Setup Guide'}</span>
          {showGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Expandable 60-Second Setup Guide */}
      {showGuide && (
        <div className="p-4 rounded-2xl bg-slate-950/70 border border-indigo-500/25 space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
            <Smartphone className="w-4 h-4" />
            <span>How to setup Siri on your iPhone:</span>
          </div>
          <ol className="text-xs text-slate-300 space-y-2 list-decimal list-inside pl-1 font-sans">
            <li>
              Open the built-in <strong className="text-white">Shortcuts</strong> app on your iPhone.
            </li>
            <li>
              Tap <strong className="text-white">+</strong> (top right) to create a new shortcut, and rename it to what you want to say (e.g. <strong className="text-cyan-300">"Lock My PC"</strong>).
            </li>
            <li>
              Tap <strong className="text-white">Add Action</strong> &rarr; search for <strong className="text-white">Get Contents of URL</strong> &rarr; paste the Link copied below (Method: <code className="text-cyan-300 bg-cyan-950/50 px-1 rounded">GET</code>).
            </li>
            <li>
              <strong className="text-emerald-300">For PC Status voice reply:</strong> Tap <strong className="text-white">+</strong> below the URL action &rarr; search and add <strong className="text-white">Show Result</strong> (or <strong className="text-white">Speak Text</strong>) so Siri announces the status aloud!
            </li>
            <li>
              Tap <strong className="text-white">Done</strong>. Now simply say: <strong className="text-purple-300">"Hey Siri, Lock My PC"</strong> or <strong className="text-purple-300">"Hey Siri, PC Status"</strong>!
            </li>
          </ol>
          <div className="text-[11px] text-slate-400 bg-indigo-950/20 border border-indigo-500/15 p-2.5 rounded-xl">
            💡 <strong>Pro Tip:</strong> On iPhone 15/16 Pro, you can also assign this shortcut to your physical <strong>Action Button</strong>!
          </div>
        </div>
      )}

      {/* Siri Personal Token */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-900/50 border border-cyber-border space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-mono text-slate-400 flex items-center gap-1.5">
            Personal Siri Token
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowKey(!showKey)}
              className="text-slate-400 hover:text-slate-200 transition-colors p-1"
              title={showKey ? 'Hide token' : 'Show token'}
            >
              {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={handleRotateKey}
              disabled={isRotating}
              className="text-slate-400 hover:text-amber-400 transition-colors p-1 disabled:opacity-50"
              title="Regenerate token"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${isRotating ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            type={showKey ? 'text' : 'password'}
            readOnly
            value={key}
            className="w-full bg-slate-950/80 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-200 tracking-wider focus:outline-none"
          />
          <button
            onClick={handleCopyKey}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-mono font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors shrink-0"
          >
            {copiedKey ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedKey ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>

      {/* Ready-to-Use Siri Voice Commands */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs font-mono text-slate-400 uppercase tracking-wider">
          <span>Siri Shortcuts & Webhook Links</span>
          <span className="text-[10px] lowercase text-slate-500 font-sans hidden sm:inline">Tap copy or select link</span>
        </div>

        <div className="space-y-3">
          {shortcuts.map((item) => (
            <div
              key={item.id}
              className="p-3.5 sm:p-4 rounded-2xl bg-slate-900/40 hover:bg-slate-900/70 border border-cyber-border transition-all space-y-2.5"
            >
              {/* Top Row: Icon + Title & Spoken Phrase */}
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-slate-800/80 border border-slate-700 flex items-center justify-center shrink-0">
                    {renderIcon(item.icon)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-cyan-300">
                        "{item.phrase}"
                      </span>
                      <span className="text-[10px] font-mono text-slate-400 bg-slate-800/60 px-2 py-0.5 rounded-md">
                        {item.title}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {item.description}
                    </p>
                  </div>
                </div>
              </div>

              {/* Middle Row: Visible, Full Webhook URL with 1-Tap Copy & Test Buttons */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                <div className="relative flex-1 min-w-0">
                  <input
                    type="text"
                    readOnly
                    value={item.url}
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                    className="w-full bg-slate-950/90 border border-slate-800 hover:border-slate-700 rounded-xl px-3 py-2 text-[11px] font-mono text-slate-300 select-all focus:outline-none focus:border-cyan-500/50 transition-colors"
                    title="Click to select full URL"
                  />
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleCopyUrl(item.id, item.url)}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-mono font-medium bg-purple-500/15 hover:bg-purple-500/25 text-purple-200 border border-purple-500/30 transition-all active:scale-95"
                  >
                    {copiedId === item.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-emerald-400 font-semibold">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => handleTestShortcut(item)}
                    disabled={testingId === item.id}
                    title="Test this command now"
                    className="flex items-center justify-center gap-1 px-3 py-2 rounded-xl text-xs font-mono bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/20 transition-all active:scale-95 disabled:opacity-50"
                  >
                    {testingId === item.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current" />
                    )}
                    <span>Test</span>
                  </button>
                </div>
              </div>

              {/* In-line test feedback */}
              {testResult && testResult.id === item.id && (
                <div
                  className={`text-xs p-2.5 rounded-xl border flex items-center gap-2 animate-in fade-in duration-200 ${
                    testResult.success
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  }`}
                >
                  {testResult.success ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  )}
                  <span className="font-mono text-[11px]">Siri Voice Output: "{testResult.message}"</span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
