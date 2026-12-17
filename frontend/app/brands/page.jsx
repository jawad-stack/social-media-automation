'use client';

import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import DashboardShell from '@/components/DashboardShell';
import { WEEKDAY_NAMES } from '@/lib/formatters';
import { api } from '@/services/api';

export default function BrandsPage() {
  const [brands, setBrands] = useState([]);
  const [forms, setForms] = useState({});
  const [message, setMessage] = useState('');
  const [savingId, setSavingId] = useState('');

  async function loadBrands() {
    const res = await api.listBrands();
    const list = res.brands || [];
    setBrands(list);
    const map = {};
    for (const b of list) {
      map[b.id] = {
        name: b.name,
        description: b.description,
        toneOfVoice: b.toneOfVoice,
        targetAudience: b.targetAudience,
        contentPillarsText: (b.contentPillars || []).join('\n'),
        topicsText: (b.topics || []).join('\n'),
        hashtagsText: (b.hashtags || []).join(' '),
        postingDays: b.postingDays || [1, 3, 5],
        postingTime: b.postingTime || '09:00',
        timezone: b.timezone || 'Asia/Karachi',
        postsPerWeek: b.postsPerWeek || 3,
        autoScheduleStartDate: b.autoScheduleStartAt
          ? new Date(b.autoScheduleStartAt).toLocaleDateString('en-CA', {
              timeZone: b.timezone || 'Asia/Karachi',
            })
          : '',
        isActive: b.isActive,
      };
    }
    setForms(map);
  }

  useEffect(() => {
    loadBrands().catch((err) => setMessage(err.message));
  }, []);

  function updateField(brandId, key, val) {
    setForms((prev) => ({
      ...prev,
      [brandId]: { ...prev[brandId], [key]: val },
    }));
  }

  function toggleDay(brandId, dayIdx) {
    const current = forms[brandId]?.postingDays || [];
    const next = current.includes(dayIdx)
      ? current.filter((d) => d !== dayIdx)
      : [...current, dayIdx].sort((a, b) => a - b);
    if (next.length > 0) {
      updateField(brandId, 'postingDays', next);
    }
  }

  async function handleSave(brandId) {
    const f = forms[brandId];
    setSavingId(brandId);
    setMessage('');
    try {
      await api.updateBrand(brandId, {
        name: f.name,
        description: f.description,
        toneOfVoice: f.toneOfVoice,
        targetAudience: f.targetAudience,
        contentPillars: f.contentPillarsText.split('\n').map((s) => s.trim()).filter(Boolean),
        topics: f.topicsText.split('\n').map((s) => s.trim()).filter(Boolean),
        hashtags: f.hashtagsText
          .split(/[\s,]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        postingDays: f.postingDays,
        postingTime: f.postingTime,
        timezone: f.timezone,
        postsPerWeek: Number(f.postsPerWeek),
        autoScheduleStartAt: f.autoScheduleStartDate
          ? new Date(`${f.autoScheduleStartDate}T00:00:00+05:00`).toISOString()
          : null,
        isActive: f.isActive,
      });
      setMessage(`Updated "${f.name}" configuration.`);
      await loadBrands();
    } catch (err) {
      setMessage(err.message);
    } finally {
      setSavingId('');
    }
  }

  return (
    <DashboardShell
      title="Brand Settings"
      subtitle="Configure brand identities, AI voice rules, and publishing schedules separately"
    >
      {message && (
        <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
          {message}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {brands.map((brand) => {
          const f = forms[brand.id];
          if (!f) return null;

          return (
            <div key={brand.id} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">{brand.name}</h2>
                  <p className="text-xs text-slate-500">{brand.brandType} Brand</p>
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={f.isActive}
                    onChange={(e) => updateField(brand.id, 'isActive', e.target.checked)}
                  />
                  Active
                </label>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Positioning</label>
                <textarea
                  rows={2}
                  value={f.description}
                  onChange={(e) => updateField(brand.id, 'description', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Tone of Voice</label>
                <textarea
                  rows={3}
                  value={f.toneOfVoice}
                  onChange={(e) => updateField(brand.id, 'toneOfVoice', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2 text-xs"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Content Pillars (one per line)
                  </label>
                  <textarea
                    rows={4}
                    value={f.contentPillarsText}
                    onChange={(e) => updateField(brand.id, 'contentPillarsText', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 p-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Topics (one per line)
                  </label>
                  <textarea
                    rows={4}
                    value={f.topicsText}
                    onChange={(e) => updateField(brand.id, 'topicsText', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 p-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Posting Days
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAY_NAMES.map((dayName, idx) => {
                    const active = f.postingDays.includes(idx);
                    return (
                      <button
                        key={dayName}
                        type="button"
                        onClick={() => toggleDay(brand.id, idx)}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                          active
                            ? 'border-[#0a66c2] bg-blue-50 text-[#0a66c2]'
                            : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        {dayName.slice(0, 3)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Time (24h)</label>
                  <input
                    value={f.postingTime}
                    onChange={(e) => updateField(brand.id, 'postingTime', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Timezone</label>
                  <input
                    value={f.timezone}
                    onChange={(e) => updateField(brand.id, 'timezone', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Posts / Week</label>
                  <input
                    type="number"
                    min={1}
                    max={7}
                    value={f.postsPerWeek}
                    onChange={(e) => updateField(brand.id, 'postsPerWeek', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Auto-Gen Start Date
                  </label>
                  <input
                    type="date"
                    value={f.autoScheduleStartDate}
                    onChange={(e) => updateField(brand.id, 'autoScheduleStartDate', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <button
                onClick={() => handleSave(brand.id)}
                disabled={savingId === brand.id}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0a66c2] px-4 py-2 text-xs font-medium text-white hover:bg-[#004182] disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {savingId === brand.id ? 'Saving...' : 'Save Brand Settings'}
              </button>
            </div>
          );
        })}
      </div>
    </DashboardShell>
  );
}
