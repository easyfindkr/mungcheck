'use client';

import React, { useState, useRef, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  Camera,
  Image as ImageIcon,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Search,
} from 'lucide-react';
import type { Status } from '@/lib/assessment-rules';
import { formatNutrient, NUTRIENT_NAMES, type Label } from '@/lib/label';
import { ALLERGENS, CONDITIONS, type AllergenId, type ConditionId, type PetProfile } from '@/lib/profile';
import type { Assessment } from '@/lib/rule-engine';
import { SAMPLES } from '@/lib/samples';

// Supabase 클라이언트 연결
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const supabase = supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

type BreedInfo = {
  id: string;
  name_ko: string;
  name_en: string;
  default_conditions: string[];
};

// DB 연결 실패 시 대비용 기본 3종
const FALLBACK_BREEDS: BreedInfo[] = [
  { id: 'yorkshire_terrier', name_ko: '요크셔테리어', name_en: 'Yorkshire Terrier', default_conditions: ['슬개골/관절', '기관지 협착', '간/대사'] },
  { id: 'maltese', name_ko: '말티즈', name_en: 'Maltese', default_conditions: ['슬개골/관절', '눈물/안구', '간/대사'] },
  { id: 'poodle', name_ko: '푸들 (토이/미니어처)', name_en: 'Poodle', default_conditions: ['슬개골/관절', '눈/백내장', '귀/피부 알러지'] },
];

const STATUS_META: Record<Status, { label: string; summary: string; color: string; bg: string; border: string; dot: string; icon: typeof CheckCircle2 }> = {
  green: { label: '확인된 주의사항 없음', summary: '확인 가능한 성분과 등록된 관리 기준에서 주의사항이 발견되지 않았습니다.', color: 'text-[#2E6B4E]', bg: 'bg-[#EEF5F1]', border: 'border-[#CFE0D6]', dot: 'bg-[#43845A]', icon: CheckCircle2 },
  amber: { label: '주의', summary: '건강 관리 목적이나 보호자 기피 성분에 해당합니다.', color: 'text-[#855A00]', bg: 'bg-[#FDF6E7]', border: 'border-[#EBD8B0]', dot: 'bg-[#D09F33]', icon: AlertTriangle },
  red: { label: '급여 주의', summary: '유해 원료나 등록한 알레르기 원료가 발견되었습니다.', color: 'text-[#A63A2B]', bg: 'bg-[#FAEDEB]', border: 'border-[#E8C5BF]', dot: 'bg-[#C45248]', icon: ShieldAlert },
  gray: { label: '확인 필요', summary: '표기되지 않았거나 확인이 더 필요한 정보가 있어 판단할 수 없습니다.', color: 'text-[#55585F]', bg: 'bg-[#F0F0F2]', border: 'border-[#D5D6DA]', dot: 'bg-[#8F929B]', icon: HelpCircle },
};

// 수의사와 협의한 뒤 다음 버전에서 문구를 바꾼다.
const VET_NOTICE = {
  title: '먹이기 전에 수의사에게 확인하세요',
  body: '이 결과는 성분표에 표시된 정보를 정리한 참고 자료이며 진단이나 처방이 아닙니다. 질환이나 알레르기가 있거나 약을 먹고 있다면 꼭 수의사와 상의해 주세요.',
};

const entries = <K extends string>(options: Record<K, string>) => Object.entries(options) as [K, string][];
const toggle = <T,>(items: T[], item: T) =>
  items.includes(item) ? items.filter((i) => i !== item) : [...items, item];

/** 같은 요청을 다시 보내면 성공할 수 있는 오류 */
class RetryableError extends Error {}

async function postForResult<T>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, { method: 'POST', ...init }).catch(() => {
    throw new RetryableError('서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.');
  });
  if (res.status === 413) {
    throw new Error('사진 용량이 너무 큽니다. 더 가까이 찍거나 다른 사진으로 시도해 주세요.');
  }
  const data = await res.json().catch(() => null);
  if (res.ok && data) return data;
  const message = data?.error || '일시적인 문제가 생겼습니다. 잠시 뒤 다시 시도해 주세요.';
  throw res.status >= 500 || res.ok ? new RetryableError(message) : new Error(message);
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-full px-3.5 py-1.5 text-xs border transition ${
        active ? 'bg-[#1E1E1E] text-white border-[#1E1E1E]' : 'bg-white text-[#1E1E1E] border-[#E6E2DC]'
      }`}
    >
      {children}
    </button>
  );
}

// 모바일 고화질 사진을 Vercel 4.5MB 제한에 걸리지 않도록 자동 압축
async function compressImage(file: File, maxSize = 1600, quality = 0.8): Promise<File> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;

      if (width > maxSize || height > maxSize) {
        if (width > height) {
          height = Math.round((height * maxSize) / width);
          width = maxSize;
        } else {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          resolve(new File([blob], 'scan.jpg', { type: 'image/jpeg' }));
        },
        'image/jpeg',
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };

    img.src = url;
  });
}

export default function MungCheckApp() {
  const [step, setStep] = useState<'profile' | 'scan' | 'result'>('profile');
  const [breeds, setBreeds] = useState<BreedInfo[]>(FALLBACK_BREEDS);
  const [breedQuery, setBreedQuery] = useState('');
  const [breedId, setBreedId] = useState<string>('yorkshire_terrier');
  const [age, setAge] = useState<number>(12);
  const [conditions, setConditions] = useState<ConditionId[]>([]);
  const [allergies, setAllergies] = useState<AllergenId[]>([]);
  const [avoidText, setAvoidText] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  // 일시적 오류일 때만 남겨 두고, 사진을 다시 고르지 않아도 되게 한다.
  const [failedPhoto, setFailedPhoto] = useState<File | null>(null);
  const [label, setLabel] = useState<Label | null>(null);
  // 프로필을 바꾸면 이전 판정을 지우고, 같은 성분표로 다시 판정한다.
  const [assessment, setAssessment] = useState<Assessment | null>(null);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const albumInputRef = useRef<HTMLInputElement>(null);

  // Supabase에서 100종+ 견종 데이터 불러오기
  useEffect(() => {
    async function loadBreeds() {
      if (!supabase) return;
      const { data, error } = await supabase
        .from('breeds')
        .select('id, name_ko, name_en, default_conditions')
        .order('name_ko', { ascending: true });

      if (!error && data && data.length > 0) {
        setBreeds(data);
        if (!data.find((b) => b.id === breedId)) {
          setBreedId(data[0].id);
        }
      }
    }
    loadBreeds();
  }, []);

  const filteredBreeds = breeds.filter(
    (b) =>
      b.name_ko.toLowerCase().includes(breedQuery.toLowerCase()) ||
      b.name_en.toLowerCase().includes(breedQuery.toLowerCase())
  );

  const currentBreed =
    filteredBreeds.find((b) => b.id === breedId) ||
    filteredBreeds[0] ||
    breeds[0];

  const breedTips = [
    ...(currentBreed?.default_conditions || []),
    ...(age >= 11 ? ['심장/신장 노령 관리'] : []),
  ];

  const profile: PetProfile = {
    conditions,
    allergies,
    avoidIngredients: avoidText.split(',').map((v) => v.trim()).filter(Boolean),
  };

  const run = async (work: () => Promise<{ label: Label; assessment: Assessment }>) => {
    setIsAnalyzing(true);
    setErrorMsg(null);
    setFailedPhoto(null);
    try {
      const data = await work();
      setLabel(data.label);
      setAssessment(data.assessment);
      setStep('result');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '오류가 발생했습니다.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const analyzePhoto = (file: File) =>
    run(async () => {
      const formData = new FormData();
      formData.append('image', await compressImage(file));
      formData.append('profile', JSON.stringify(profile));
      try {
        return await postForResult('/api/analyze', { body: formData });
      } catch (err) {
        if (err instanceof RetryableError) setFailedPhoto(file);
        throw err;
      }
    });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;

    await analyzePhoto(file);
    input.value = '';
  };

  // AI를 호출하지 않고 이미 읽은 성분표를 판정한다.
  const assessLabel = (target: Label) =>
    run(async () => {
      const next = await postForResult<Assessment>('/api/assess', {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: target, profile }),
      });
      return { label: target, assessment: next };
    });

  const openResult = () => {
    if (assessment) setStep('result');
    else if (label) assessLabel(label);
  };

  const profileSummary = [
    ...conditions.map((id) => CONDITIONS[id]),
    ...allergies.map((id) => `${ALLERGENS[id]} 알레르기`),
    ...profile.avoidIngredients.map((v) => `${v} 기피`),
  ];

  return (
    <div className="min-h-screen bg-[#F9F8F6] text-[#1E1E1E] font-sans">
      <div className="mx-auto max-w-md min-h-screen flex flex-col px-5 pb-10">
        {/* 헤더 */}
        <header className="flex items-center justify-between py-5 border-b border-[#E6E2DC]">
          <button onClick={() => setStep('profile')} className="flex items-center gap-2 font-bold text-lg tracking-tight">
            <span className="inline-flex flex-col gap-0.5 bg-[#1E1E1E] p-1 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-[#D96B52]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#E0A83B]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#5B9A78]" />
            </span>
            멍체크
          </button>
          <nav className="flex items-center gap-4 text-sm text-[#8A857E]">
            <button onClick={() => setStep('profile')} className={step === 'profile' ? 'text-[#1E1E1E] font-semibold underline underline-offset-4' : ''}>프로필</button>
            <button onClick={() => setStep('scan')} className={step === 'scan' ? 'text-[#1E1E1E] font-semibold underline underline-offset-4' : ''}>스캔</button>
            <button onClick={openResult} disabled={!label || isAnalyzing} className={step === 'result' ? 'text-[#1E1E1E] font-semibold underline underline-offset-4' : 'opacity-50'}>결과</button>
          </nav>
        </header>

        {/* 1단계: 프로필 */}
        {step === 'profile' && (
          <main className="flex-1 pt-8 flex flex-col gap-7">
            <div>
              <h1 className="text-3xl font-bold leading-tight tracking-tight">어떤 아이가<br />먹을 간식인가요?</h1>
              <p className="mt-2 text-sm text-[#6E6A63]">
                {breeds.length}종 데이터베이스에서 견종과 나이에 맞춰 살펴볼 항목을 골라 드립니다.
              </p>
            </div>

            <div className="flex flex-col gap-3">
              {/* 견종 검색창 */}
              <div className="relative">
                <Search className="w-4 h-4 text-[#8A857E] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={breedQuery}
                  onChange={(e) => {
                    const q = e.target.value;
                    setBreedQuery(q);
                    const firstMatch = breeds.find(
                      (b) =>
                        b.name_ko.toLowerCase().includes(q.toLowerCase()) ||
                        b.name_en.toLowerCase().includes(q.toLowerCase())
                    );
                    if (firstMatch) {
                      setBreedId(firstMatch.id);
                    }
                  }}
                  placeholder="견종 검색 (예: 말티즈, 요크셔, Shiba)"
                  className="w-full rounded-xl border border-[#E6E2DC] bg-white pl-9 pr-9 py-2.5 text-sm focus:outline-none focus:border-[#1E1E1E]"
                />
                {breedQuery && (
                  <button
                    type="button"
                    onClick={() => setBreedQuery('')}
                    aria-label="검색어 지우기"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#8A857E] hover:text-[#1E1E1E]"
                  >
                    ✕
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-[#6E6A63] mb-1.5">견종 ({filteredBreeds.length}종)</label>
                  <select
                    value={currentBreed?.id || ''}
                    onChange={(e) => {
                      setBreedId(e.target.value);
                      setBreedQuery('');
                    }}
                    className="w-full rounded-xl border border-[#E6E2DC] bg-white px-3 py-3 text-sm focus:outline-none focus:border-[#1E1E1E]"
                  >
                    {filteredBreeds.map((b) => (
                      <option key={b.id} value={b.id}>{b.name_ko}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6A63] mb-1.5">나이</label>
                  <select
                    value={age}
                    onChange={(e) => setAge(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#E6E2DC] bg-white px-3 py-3 text-sm focus:outline-none focus:border-[#1E1E1E]"
                  >
                    {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>{n}세</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="border-t border-[#E6E2DC] pt-6">
              <h2 className="text-base font-semibold">견종과 나이 참고 정보</h2>
              <p className="text-xs text-[#6E6A63] mt-1">
                {currentBreed?.name_ko} 보호자가 흔히 살피는 항목입니다. 진단이 아니므로 판정에는 쓰지 않습니다.
              </p>
              <div className="flex flex-wrap gap-2 mt-3">
                {breedTips.map((cond) => (
                  <span key={cond} className="inline-flex items-center gap-1.5 rounded-full bg-[#EFECE6] text-[#4A4640] px-3.5 py-1.5 text-xs font-medium">
                    {cond}
                  </span>
                ))}
              </div>
            </div>

            <div className="border-t border-[#E6E2DC] pt-6">
              <h2 className="text-base font-semibold">진단받은 질환</h2>
              <p className="text-xs text-[#6E6A63] mt-1">수의사에게 진단받은 것만 눌러 주세요.</p>
              <div className="flex flex-wrap gap-2 mt-3">
                {entries(CONDITIONS).map(([id, name]) => (
                  <Chip key={id} active={conditions.includes(id)} onClick={() => { setConditions(toggle(conditions, id)); setAssessment(null); }}>
                    {name}
                  </Chip>
                ))}
              </div>
            </div>

            <div className="border-t border-[#E6E2DC] pt-6">
              <h2 className="text-base font-semibold">알레르기</h2>
              <div className="flex flex-wrap gap-2 mt-3">
                {entries(ALLERGENS).map(([id, name]) => (
                  <Chip key={id} active={allergies.includes(id)} onClick={() => { setAllergies(toggle(allergies, id)); setAssessment(null); }}>
                    {name}
                  </Chip>
                ))}
              </div>
              <label htmlFor="avoid" className="block text-sm font-semibold mt-5">피하고 싶은 원료</label>
              <input
                id="avoid"
                type="text"
                value={avoidText}
                onChange={(e) => { setAvoidText(e.target.value); setAssessment(null); }}
                placeholder="예: 글리세린, 연어"
                className="mt-2 w-full rounded-xl border border-[#E6E2DC] bg-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#1E1E1E]"
              />
              <p className="text-xs text-[#6E6A63] mt-1.5">여러 개는 쉼표로 나눠 적어 주세요.</p>
            </div>

            {errorMsg && <p role="alert" className="text-xs text-[#A63A2B]">{errorMsg}</p>}
            <div className="mt-auto flex flex-col gap-2">
              {label && (
                <button
                  onClick={openResult}
                  disabled={isAnalyzing}
                  className="w-full rounded-xl border border-[#1E1E1E] bg-white py-4 text-sm font-semibold"
                >
                  방금 읽은 성분표로 결과 보기
                </button>
              )}
              <button
                onClick={() => setStep('scan')}
                className="w-full rounded-xl bg-[#1E1E1E] text-white py-4 text-sm font-semibold hover:opacity-90 transition"
              >
                성분표 스캔 시작하기
              </button>
            </div>
          </main>
        )}

        {/* 2단계: 스캔 */}
        {step === 'scan' && (
          <main className="flex-1 pt-8 flex flex-col gap-6">
            <div>
              <h1 className="text-3xl font-bold leading-tight tracking-tight">포장 뒷면을<br />찍어 주세요</h1>
              <p className="mt-2 text-sm text-[#6E6A63]">등록성분과 원재료명이 한 장에 들어오면 가장 정확합니다.</p>
            </div>

            {/* 1. 카메라 전용 (capture 속성 유지) */}
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileUpload}
              className="hidden"
            />
            {/* 2. 앨범/갤러리 전용 (capture 속성 제거) */}
            <input
              ref={albumInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileUpload}
              className="hidden"
            />

            <div className="rounded-2xl border border-[#E6E2DC] bg-white p-5 flex flex-col gap-3">
              {isAnalyzing ? (
                <div className="py-12 flex flex-col items-center gap-3 text-center">
                  <Sparkles className="w-8 h-8 animate-pulse text-[#1E1E1E]" />
                  <p className="text-sm font-medium">성분표를 읽고 있습니다</p>
                  <p className="text-xs text-[#8A857E]">잠시만 기다려 주세요</p>
                </div>
              ) : (
                <>
                  <button
                    onClick={() => cameraInputRef.current?.click()}
                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#1E1E1E] text-white py-4 text-sm font-semibold"
                  >
                    <Camera className="w-4 h-4" /> 카메라로 바로 촬영하기
                  </button>
                  <button
                    onClick={() => albumInputRef.current?.click()}
                    className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#E6E2DC] bg-[#F9F8F6] text-[#1E1E1E] py-3.5 text-sm font-semibold"
                  >
                    <ImageIcon className="w-4 h-4" /> 앨범에서 사진 선택하기
                  </button>
                  <p className="text-[11px] text-center text-[#8A857E]">
                    사진은 AI 성분 분석에만 사용되며, 원본 사진은 저장되지 않습니다.
                  </p>
                </>
              )}
              {errorMsg && !isAnalyzing && (
                <div role="alert" className="break-words rounded-xl bg-[#FAEDEB] border border-[#E8C5BF] p-3 text-xs text-[#A63A2B]">
                  <p>{errorMsg}</p>
                  {failedPhoto && (
                    <button
                      type="button"
                      onClick={() => analyzePhoto(failedPhoto)}
                      className="mt-3 w-full rounded-lg border border-[#A63A2B] bg-white py-2.5 text-sm font-semibold"
                    >
                      같은 사진으로 다시 시도
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="pt-2">
              <h2 className="text-sm font-semibold mb-2">가상 제품으로 바로 테스트하기</h2>
              <div className="flex flex-col gap-2">
                {SAMPLES.map((sample) => (
                  <button
                    key={sample.title}
                    onClick={() => assessLabel(sample.label)}
                    disabled={isAnalyzing}
                    className="flex items-center justify-between rounded-xl border border-[#E6E2DC] bg-white px-4 py-3.5 text-left"
                  >
                    <div>
                      <p className="text-sm font-semibold">{sample.title}</p>
                      <p className="text-xs text-[#8A857E]">{sample.description}</p>
                    </div>
                    <span className="text-sm">→</span>
                  </button>
                ))}
              </div>
            </div>
          </main>
        )}

        {/* 3단계: 결과 */}
        {step === 'result' && label && assessment && (() => {
          const meta = STATUS_META[assessment.status];
          const Icon = meta.icon;
          return (
            <main className="flex-1 pt-6 flex flex-col gap-6">
              <div className="flex items-center justify-between border-b border-[#E6E2DC] pb-4">
                <div>
                  <p className="text-sm font-semibold">{currentBreed?.name_ko} · {age}세</p>
                  <p className="text-xs text-[#8A857E] truncate max-w-[260px]">{profileSummary.join(', ') || '등록한 개인별 조건 없음'}</p>
                </div>
                <button onClick={() => setStep('profile')} className="text-xs underline text-[#6E6A63]">수정</button>
              </div>

              <div className={`rounded-2xl border p-5 ${meta.bg} ${meta.border}`}>
                <div className="flex items-center gap-2 mb-2">
                  <Icon className={`w-6 h-6 ${meta.color}`} />
                  <span className={`text-2xl font-bold ${meta.color}`}>{meta.label}</span>
                </div>
                <p className="text-base font-semibold">{label.productName ?? '미확인 제품'}</p>
                <p className="text-sm text-[#4A4640] mt-1">{meta.summary}</p>
                {assessment.findings.length > 0 && (
                  <ul className="mt-5 space-y-4">
                    {assessment.findings.map((f) => (
                      <li key={f.ruleId + f.title} className="flex gap-2.5">
                        <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${STATUS_META[f.status].dot}`} />
                        <div>
                          <p className="text-sm font-semibold">
                            <span className={STATUS_META[f.status].color}>{STATUS_META[f.status].label}</span> · {f.title}
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-[#3A3631]">{f.detail}</p>
                          {f.ingredients.length > 0 && (
                            <p className="mt-0.5 text-xs text-[#6E6A63]">원재료 표기: {f.ingredients.join(', ')}</p>
                          )}
                          {f.reference && (
                            <p className="mt-0.5 text-xs text-[#6E6A63]">
                              출처:{' '}
                              <a href={f.reference.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                                {f.reference.name}
                              </a>
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <section aria-labelledby="vet-notice" className="flex gap-3 rounded-2xl border border-[#1E1E1E] bg-white p-4">
                <Stethoscope aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <h2 id="vet-notice" className="text-sm font-semibold">{VET_NOTICE.title}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#3A3631]">{VET_NOTICE.body}</p>
                </div>
              </section>

              <div>
                <h2 className="text-sm font-semibold mb-2">읽은 성분</h2>
                <dl className="rounded-xl border border-[#E6E2DC] bg-white divide-y divide-[#F0ECE6] text-xs">
                  {label.nutrients.map((n) => (
                    <div key={n.id} className="flex justify-between px-4 py-3">
                      <dt className="text-[#6E6A63]">{NUTRIENT_NAMES[n.id]}</dt>
                      <dd className={n.state === 'declared' ? 'font-medium' : 'text-[#6E6A63]'}>{formatNutrient(n)}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div>
                <h2 className="text-sm font-semibold mb-2">읽은 원재료</h2>
                <p className="text-xs leading-relaxed text-[#3A3631]">
                  {label.ingredients.join(', ') || '읽은 원재료가 없습니다.'}
                </p>
                <p className="mt-2 text-xs text-[#6E6A63]">포장에 적힌 내용과 같은지 확인해 주세요.</p>
              </div>

              <button
                onClick={() => setStep('scan')}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#1E1E1E] text-white py-4 text-sm font-semibold"
              >
                <RotateCcw className="w-4 h-4" /> 다른 제품 스캔하기
              </button>

              <p className="text-[11px] text-[#8A857E] leading-relaxed">
                공개 자료를 바탕으로 한 판독 기준이며, 아직 수의학 검수를 받지 않았습니다.
              </p>
            </main>
          );
        })()}
      </div>
    </div>
  );
}
