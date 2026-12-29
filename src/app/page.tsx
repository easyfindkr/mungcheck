'use client';

import React, { useState, useRef, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import { Camera, RotateCcw, AlertTriangle, CheckCircle2, ShieldAlert, Sparkles, Search } from 'lucide-react';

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

  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const currentBreed = breeds.find((b) => b.id === breedId) || breeds[0];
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
      const formData = new FormData();
      formData.append('image', file);
      formData.append('breed', currentBreed.name_ko);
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