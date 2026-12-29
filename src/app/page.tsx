'use client';

import React, { useState, useRef, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  Camera,
  Image as ImageIcon,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Sparkles,
  Search,
} from 'lucide-react';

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

const EXTRA_ALLERGIES = ['췌장염', '닭고기 알러지', '소고기 알러지', '글루텐', '달걀'];

type AnalysisResult = {
  product_name: string;
  status: 'safe' | 'caution' | 'danger';
  headline: string;
  reasons: string[];
  nutrients: {
    protein: string;
    fat: string;
    sodium: string;
    phosphorus: string;
  };
  flagged_ingredients: string[];
};

const SAMPLE_HIGH_FAT: AnalysisResult = {
  product_name: '리치 치킨&치즈 져키 (샘플)',
  status: 'danger',
  headline: '지방과 나트륨 함량이 높아 노령견·췌장 관리에 주의가 필요합니다.',
  reasons: [
    '조지방 24%로 고지방 간식에 해당합니다.',
    '나트륨 1.4%로 심장·신장 관리 기준 대비 높은 편입니다.',
  ],
  nutrients: { protein: '32%', fat: '24%', sodium: '1.4%', phosphorus: '0.9%' },
  flagged_ingredients: ['닭고기 부산물', '정제소금', '인공향료'],
};

const SAMPLE_SAFE: AnalysisResult = {
  product_name: '흰살생선 고구마 저지방 바이트 (샘플)',
  status: 'safe',
  headline: '지방과 나트륨이 낮아 부담이 적은 성분 구성입니다.',
  reasons: [
    '조지방 1.8%로 저지방 간식 기준에 부합합니다.',
    '인공색소 및 고염분 원료가 확인되지 않았습니다.',
  ],
  nutrients: { protein: '9%', fat: '1.8%', sodium: '0.12%', phosphorus: '0.08%' },
  flagged_ingredients: [],
};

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
  const [selectedAllergies, setSelectedAllergies] = useState<string[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);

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

  const activeConditions = [
    ...(currentBreed?.default_conditions || []),
    ...(age >= 11 ? ['심장/신장 노령 관리'] : []),
  ];

  const toggleAllergy = (item: string) => {
    setSelectedAllergies((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]
    );
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsAnalyzing(true);
    setErrorMsg(null);

    try {
      // 전송 전 이미지 자동 압축
      const compressedFile = await compressImage(file);

      const formData = new FormData();
      formData.append('image', compressedFile);
      formData.append('breed', currentBreed.name_ko);
      formData.append('age', String(age));
      formData.append('conditions', JSON.stringify(activeConditions));
      formData.append('allergies', JSON.stringify(selectedAllergies));

      const res = await fetch('/api/analyze', {
        method: 'POST',
        body: formData,
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        const text = await res.text();
        if (res.status === 413 || text.includes('Request Entity Too Large')) {
          throw new Error('사진 용량이 너무 큽니다. 더 가까이 찍거나 다른 사진으로 시도해 주세요.');
        }
        throw new Error(`서버 응답 오류가 발생했습니다. (${res.status})`);
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || '분석에 실패했습니다.');
      }

      setResult(data);
      setStep('result');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '오류가 발생했습니다.');
    } finally {
      setIsAnalyzing(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (albumInputRef.current) albumInputRef.current.value = '';
    }
  };

  const runSample = (sample: AnalysisResult) => {
    setIsAnalyzing(true);
    setErrorMsg(null);
    setTimeout(() => {
      setResult(sample);
      setIsAnalyzing(false);
      setStep('result');
    }, 800);
  };

  const statusMeta = {
    safe: { label: '안심', color: 'text-[#2E6B4E]', bg: 'bg-[#EEF5F1]', border: 'border-[#CFE0D6]', icon: CheckCircle2 },
    caution: { label: '주의', color: 'text-[#9A6700]', bg: 'bg-[#FDF6E7]', border: 'border-[#EBD8B0]', icon: AlertTriangle },
    danger: { label: '급여 주의', color: 'text-[#A63A2B]', bg: 'bg-[#FAEDEB]', border: 'border-[#E8C5BF]', icon: ShieldAlert },
  };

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
            <button onClick={() => result && setStep('result')} className={step === 'result' ? 'text-[#1E1E1E] font-semibold underline underline-offset-4' : 'opacity-50'}>결과</button>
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
              <h2 className="text-base font-semibold">살펴볼 취약점</h2>
              <p className="text-xs text-[#6E6A63] mt-1">
                {currentBreed?.name_ko} 기본 항목입니다.{age >= 11 ? ' 11세 이상이라 심장/신장 관리도 넣었습니다.' : ''}
              </p>
              <div className="flex flex-wrap gap-2 mt-3">
                {activeConditions.map((cond) => (
                  <span key={cond} className="inline-flex items-center gap-1.5 rounded-full bg-[#1E1E1E] text-white px-3.5 py-1.5 text-xs font-medium">
                    ✓ {cond} <span className="text-[10px] text-[#B8B4AC]">자동</span>
                  </span>
                ))}
              </div>
            </div>

            <div className="border-t border-[#E6E2DC] pt-6">
              <h2 className="text-base font-semibold">알러지와 질환</h2>
              <p className="text-xs text-[#6E6A63] mt-1">해당하는 것을 모두 눌러 주세요.</p>
              <div className="flex flex-wrap gap-2 mt-3">
                {EXTRA_ALLERGIES.map((item) => {
                  const active = selectedAllergies.includes(item);
                  return (
                    <button
                      key={item}
                      onClick={() => toggleAllergy(item)}
                      className={`rounded-full px-3.5 py-1.5 text-xs border transition ${
                        active ? 'bg-[#1E1E1E] text-white border-[#1E1E1E]' : 'bg-white text-[#1E1E1E] border-[#E6E2DC]'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              onClick={() => setStep('scan')}
              className="mt-auto w-full rounded-xl bg-[#1E1E1E] text-white py-4 text-sm font-semibold hover:opacity-90 transition"
            >
              성분표 스캔 시작하기
            </button>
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
                  <p className="text-sm font-medium">AI가 성분표를 판독하고 있습니다...</p>
                  <p className="text-xs text-[#8A857E]">잠시만 기다려 주세요 (약 2~4초)</p>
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
              {errorMsg && (
                <div className="rounded-xl bg-[#FAEDEB] border border-[#E8C5BF] p-3 text-xs text-[#A63A2B]">
                  {errorMsg}
                </div>
              )}
            </div>

            <div className="pt-2">
              <h2 className="text-sm font-semibold mb-2">샘플 성분표로 바로 테스트하기</h2>
              <div className="flex flex-col gap-2">
                <button
                  onClick={() => runSample(SAMPLE_HIGH_FAT)}
                  className="flex items-center justify-between rounded-xl border border-[#E6E2DC] bg-white px-4 py-3.5 text-left"
                >
                  <div>
                    <p className="text-sm font-semibold">고지방·고나트륨 간식</p>
                    <p className="text-xs text-[#8A857E]">지방 24% · 나트륨 1.4%</p>
                  </div>
                  <span className="text-sm">→</span>
                </button>
                <button
                  onClick={() => runSample(SAMPLE_SAFE)}
                  className="flex items-center justify-between rounded-xl border border-[#E6E2DC] bg-white px-4 py-3.5 text-left"
                >
                  <div>
                    <p className="text-sm font-semibold">안전한 저지방 간식</p>
                    <p className="text-xs text-[#8A857E]">지방 1.8% · 나트륨 0.12%</p>
                  </div>
                  <span className="text-sm">→</span>
                </button>
              </div>
            </div>
          </main>
        )}

        {/* 3단계: 결과 */}
        {step === 'result' && result && (() => {
          const meta = statusMeta[result.status] || statusMeta.caution;
          const Icon = meta.icon;
          return (
            <main className="flex-1 pt-6 flex flex-col gap-6">
              <div className="flex items-center justify-between border-b border-[#E6E2DC] pb-4">
                <div>
                  <p className="text-sm font-semibold">{currentBreed?.name_ko} · {age}세</p>
                  <p className="text-xs text-[#8A857E] truncate max-w-[260px]">{activeConditions.join(', ')}</p>
                </div>
                <button onClick={() => setStep('profile')} className="text-xs underline text-[#6E6A63]">수정</button>
              </div>

              <div className={`rounded-2xl border p-5 ${meta.bg} ${meta.border}`}>
                <div className="flex items-center gap-2 mb-2">
                  <Icon className={`w-6 h-6 ${meta.color}`} />
                  <span className={`text-2xl font-bold ${meta.color}`}>{meta.label}</span>
                </div>
                <p className="text-base font-semibold">{result.product_name}</p>
                <p className="text-sm text-[#4A4640] mt-1">{result.headline}</p>
                <ul className="mt-4 space-y-2">
                  {result.reasons.map((r, idx) => (
                    <li key={idx} className="text-xs leading-relaxed text-[#3A3631]">• {r}</li>
                  ))}
                </ul>
              </div>

              <div>
                <h2 className="text-sm font-semibold mb-2">추출된 성분</h2>
                <div className="rounded-xl border border-[#E6E2DC] bg-white divide-y divide-[#F0ECE6] text-xs">
                  <div className="flex justify-between px-4 py-3"><span className="text-[#6E6A63]">조단백</span><span className="font-medium">{result.nutrients.protein}</span></div>
                  <div className="flex justify-between px-4 py-3"><span className="text-[#6E6A63]">조지방</span><span className="font-medium">{result.nutrients.fat}</span></div>
                  <div className="flex justify-between px-4 py-3"><span className="text-[#6E6A63]">나트륨</span><span className="font-medium">{result.nutrients.sodium}</span></div>
                  <div className="flex justify-between px-4 py-3"><span className="text-[#6E6A63]">인</span><span className="font-medium">{result.nutrients.phosphorus}</span></div>
                </div>
              </div>

              {result.flagged_ingredients.length > 0 && (
                <div>
                  <h2 className="text-sm font-semibold mb-2">주의 원재료</h2>
                  <div className="flex flex-wrap gap-2">
                    {result.flagged_ingredients.map((ing, i) => (
                      <span key={i} className="rounded-full bg-[#FAEDEB] border border-[#E8C5BF] text-[#A63A2B] px-3 py-1 text-xs">
                        {ing}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <button
                onClick={() => setStep('scan')}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#1E1E1E] text-white py-4 text-sm font-semibold"
              >
                <RotateCcw className="w-4 h-4" /> 다른 제품 스캔하기
              </button>

              <p className="text-[11px] text-[#8A857E] leading-relaxed">
                표시된 성분표 기반의 일반 정보이며 수의학적 진단이나 처방을 대체하지 않습니다.
              </p>
            </main>
          );
        })()}
      </div>
    </div>
  );
}
