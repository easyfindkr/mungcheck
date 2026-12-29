'use client';

import React, { useState, useRef } from 'react';
import { Camera, Upload, RotateCcw, AlertTriangle, CheckCircle2, ShieldAlert, Sparkles } from 'lucide-react';

type BreedInfo = {
  id: string;
  name: string;
  defaultConditions: string[];
};

const BREEDS: BreedInfo[] = [
  { id: 'yorkshire_terrier', name: '요크셔테리어', defaultConditions: ['슬개골/관절', '기관지 협착', '간/대사'] },
  { id: 'maltese', name: '말티즈', defaultConditions: ['슬개골/관절', '눈물/안구', '간/대사'] },
  { id: 'poodle', name: '푸들', defaultConditions: ['슬개골/관절', '눈/백내장', '귀/피부 알러지'] },
  { id: 'pomeranian', name: '포메라니안', defaultConditions: ['슬개골/관절', '기관지 협착', '피부/탈모'] },
  { id: 'bichon_frise', name: '비숑 프리제', defaultConditions: ['슬개골/관절', '피부/알러지', '요로/방광'] },
  { id: 'shih_tzu', name: '시츄', defaultConditions: ['신장/요로', '안구 질환', '호흡기/기관지'] },
  { id: 'chihuahua', name: '치와와', defaultConditions: ['심장/판막', '슬개골/관절', '치아/구강'] },
  { id: 'dachshund', name: '닥스훈트', defaultConditions: ['척추/디스크', '비만/체중', '관절'] },
  { id: 'cocker_spaniel', name: '코카스파니엘', defaultConditions: ['귀/피부 알러지', '안구/백내장', '비만/췌장'] },
  { id: 'welsh_corgi', name: '웰시코기', defaultConditions: ['척추/관절', '비만/체중', '요로'] },
  { id: 'shiba_inu', name: '시바견', defaultConditions: ['피부/아토피', '슬개골/관절', '안구/녹내장'] },
  { id: 'jindo', name: '진돗개', defaultConditions: ['관절/고관절', '피부 알러지', '갑상선'] },
  { id: 'golden_retriever', name: '골든 리트리버', defaultConditions: ['고관절/관절', '심장', '비만/종양'] },
  { id: 'labrador_retriever', name: '래브라도 리트리버', defaultConditions: ['고관절/관절', '비만/체중', '귀/피부'] },
  { id: 'miniature_schnauzer', name: '미니어처 슈나우저', defaultConditions: ['췌장염/고지혈', '요로결석', '백내장'] },
  { id: 'papillon', name: '파피용', defaultConditions: ['슬개골/관절', '치아/구강', '안구 질환'] },
  { id: 'beagle', name: '비글', defaultConditions: ['비만/체중', '귀/피부', '척추/디스크'] },
  { id: 'french_bulldog', name: '프렌치 불독', defaultConditions: ['피부/알러지', '호흡기/단두종', '소화기/장'] },
  { id: 'pug', name: '퍼그', defaultConditions: ['호흡기/단두종', '안구 질환', '비만/피부'] },
  { id: 'mixed_small', name: '믹스견 (소형/중형)', defaultConditions: ['관절/슬개골', '치아/구강', '노령견 정기관리'] },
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

export default function MungCheckApp() {
  const [step, setStep] = useState<'profile' | 'scan' | 'result'>('profile');
  const [breedId, setBreedId] = useState<string>('yorkshire_terrier');
  const [age, setAge] = useState<number>(12);
  const [selectedAllergies, setSelectedAllergies] = useState<string[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentBreed = BREEDS.find((b) => b.id === breedId) || BREEDS[0];
  const activeConditions = [
    ...currentBreed.defaultConditions,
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
      const formData = new FormData();
      formData.append('image', file);
      formData.append('breed', currentBreed.name);
      formData.append('age', String(age));
      formData.append('conditions', JSON.stringify(activeConditions));
      formData.append('allergies', JSON.stringify(selectedAllergies));

      const res = await fetch('/api/analyze', {
        method: 'POST',
        body: formData,
      });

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
      if (fileInputRef.current) fileInputRef.current.value = '';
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
              <p className="mt-2 text-sm text-[#6E6A63]">견종과 나이에 맞춰 살펴볼 항목을 골라 드립니다.</p>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-[#6E6A63] mb-1.5">견종</label>
                <select
                  value={breedId}
                  onChange={(e) => setBreedId(e.target.value)}
                  className="w-full rounded-xl border border-[#E6E2DC] bg-white px-3 py-3 text-sm focus:outline-none focus:border-[#1E1E1E]"
                >
                  {BREEDS.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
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

            <div className="border-t border-[#E6E2DC] pt-6">
              <h2 className="text-base font-semibold">살펴볼 취약점</h2>
              <p className="text-xs text-[#6E6A63] mt-1">
                {currentBreed.name} 기본 항목입니다.{age >= 11 ? ' 11세 이상이라 심장/신장 관리도 넣었습니다.' : ''}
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

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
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
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#1E1E1E] text-white py-4 text-sm font-semibold"
                  >
                    <Camera className="w-4 h-4" /> 카메라로 촬영 / 사진 올리기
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
                  <p className="text-sm font-semibold">{currentBreed.name} · {age}세</p>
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