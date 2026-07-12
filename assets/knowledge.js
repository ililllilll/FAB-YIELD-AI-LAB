export const KNOWLEDGE_ITEMS = [
  {
    title: "수율과 functional die",
    tag: "Yield",
    summary: "일반적인 die yield는 전체 die 중 기능 검사를 통과한 die의 비율로 생각할 수 있습니다.",
    detail: "기본식은 Functional Dies ÷ Total Dies × 100입니다. 그러나 데이터셋의 필드 이름만 믿지 말고, 분모·분자의 정의와 집계 시점이 같은지 확인해야 합니다. 이 데이터에서는 Functional_Dies가 Total_Dies보다 큰 행이 약 29.8%이고, 계산 수율과 원본 Yield_Percentage의 상관이 사실상 0이라 타깃 검증이 먼저입니다.",
  },
  {
    title: "공정 입력과 검사 후 결과",
    tag: "Feature timing",
    summary: "모델 입력은 예측하려는 시점에 실제로 알 수 있었던 값이어야 합니다.",
    detail: "온도, 압력, RF power, gas flow처럼 공정 전에 설정하거나 공정 중 취득하는 값과, defect count·inspection score처럼 검사가 끝난 뒤 생기는 결과는 역할이 다릅니다. Fab_ID·Equipment_ID·Production_Line은 크기나 거리 의미가 없는 범주 코드이며, Downtime_Minutes와 Remaining_Equipment_Life는 어느 시점에 확정되는 값인지 확인해야 합니다. 공정 시작 전에 수율을 예측한다면 검사 후 결과와 예측 시점 이후 값은 기본 입력에서 제외해야 합니다.",
  },
  {
    title: "데이터 누수",
    tag: "Leakage",
    summary: "정답이나 정답 이후 정보를 모델 입력에 섞어 시험 성적이 비정상적으로 높아지는 현상입니다.",
    detail: "Yield_Percentage를 예측하면서 Functional_Dies, Defect_Count, Quality_Risk_Score 같은 사후 산출물을 넣으면 실제 적용 시점에는 구할 수 없는 정보를 모델이 보게 될 수 있습니다. 높은 정확도보다 feature 생성 시점과 업무 흐름을 먼저 그려야 합니다.",
  },
  {
    title: "기준선 모델",
    tag: "Baseline",
    summary: "복잡한 AI가 최소한 넘어야 하는 가장 단순한 예측 기준입니다.",
    detail: "회귀에서는 학습 데이터 평균을 모든 행에 예측하고, 분류에서는 가장 많은 클래스를 항상 예측할 수 있습니다. 모델 MAE가 평균 기준선보다 나쁘거나 ROC-AUC가 0.5 부근이면, 모델이 유용한 신호를 찾았다고 말하기 어렵습니다.",
  },
  {
    title: "랜덤 분할과 시간 분할",
    tag: "Validation",
    summary: "랜덤 분할은 같은 시기 데이터를 섞고, 시간 분할은 과거로 미래를 예측합니다.",
    detail: "공정 drift, 설비 노후화, 계절 변화가 있다면 랜덤 분할은 미래 적용 성능을 낙관적으로 보일 수 있습니다. 이 실습은 2023~2024년 학습, 2025년 테스트를 기본으로 하고 랜덤 분할은 비교용으로 둡니다.",
  },
  {
    title: "클래스 불균형",
    tag: "Imbalance",
    summary: "정상 90%, 불량 10%처럼 클래스 크기가 크게 다른 상태입니다.",
    detail: "모든 wafer를 정상이라고 예측해도 Accuracy 90%가 나올 수 있습니다. 그래서 저수율 검출에서는 ROC-AUC뿐 아니라 PR-AUC, Recall, Precision, F1과 혼동행렬을 함께 봐야 합니다.",
  },
  {
    title: "Accuracy만 보면 안 되는 이유",
    tag: "Metrics",
    summary: "Accuracy는 어떤 종류의 오류를 냈는지와 희소 불량을 얼마나 놓쳤는지 숨길 수 있습니다.",
    detail: "Recall은 실제 저수율 중 찾아낸 비율, Precision은 저수율이라고 경보한 것 중 맞은 비율입니다. PR-AUC는 희소한 양성 클래스의 정밀도·재현율 trade-off를 요약하고, 혼동행렬은 놓친 저수율(FN)과 거짓 경보(FP)를 직접 보여 줍니다.",
  },
  {
    title: "Feature importance와 인과관계",
    tag: "Interpretation",
    summary: "중요도는 모델이 예측에 많이 사용한 변수이지, 공정 수율의 원인으로 확정된 변수가 아닙니다.",
    detail: "상관된 변수끼리 중요도가 나뉘거나, 식별자·시간 drift가 높은 중요도를 차지할 수 있습니다. 중요도는 점검 후보를 좁히는 데 사용하고, 원인 확정에는 추가 계측, 로그 확인, 물리적 메커니즘, 재현 실험이 필요합니다.",
  },
  {
    title: "Commonality analysis",
    tag: "Trace",
    summary: "저수율 wafer들이 공통으로 거친 설비, lot, batch, line, 시간대를 찾는 분석입니다.",
    detail: "특정 Equipment_ID나 Batch_ID에 저수율이 집중되면 로그·maintenance·material lot을 추가 점검할 수 있습니다. 표본 수가 적은 그룹은 우연 변동이 크므로 최소 표본 수와 기준군 비교를 함께 확인해야 합니다.",
  },
  {
    title: "Excursion detection",
    tag: "Detection",
    summary: "평소 공정 분포나 수율 수준에서 갑자기 벗어나는 이상 상태를 조기에 찾는 일입니다.",
    detail: "단일 wafer 경보만 보지 않고 시간 연속성, 설비 공통성, 여러 센서의 동시 변화, 관리 한계 초과를 함께 봅니다. 경보는 원인 확정이 아니라 hold, 추가 측정, engineering review의 시작점입니다.",
  },
  {
    title: "SPC·관리도·DOE 연결",
    tag: "Next step",
    summary: "AI 후보를 통계적 공정 관리와 설계된 실험으로 검증해야 실제 개선으로 이어집니다.",
    detail: "SPC는 공정이 안정 상태인지 시간 순서로 감시하고, 관리도는 공통 원인 변동과 특수 원인 신호를 구분하는 단서를 줍니다. 모델 기반 what-if는 DOE의 중심점·요인·범위 후보를 만드는 데 쓰고, 실제 변경은 공정 엔지니어의 안전 검토와 통제된 실험을 거쳐야 합니다.",
  },
];

export const FEATURE_LABELS = {
  Production_Line: "생산 라인",
  Process_Temperature_C: "공정 온도",
  Process_Pressure_Pa: "공정 압력",
  Process_Time_Min: "공정 시간",
  Deposition_Rate: "증착률",
  Etch_Rate: "식각률",
  Voltage_V: "전압",
  Current_A: "전류",
  RF_Power_W: "RF Power",
  Gas_Flow_Rate: "Gas Flow",
  Cleanroom_Temperature_C: "클린룸 온도",
  Cleanroom_Humidity: "클린룸 습도",
  Air_Particle_Count: "입자 수",
  Wafer_Diameter_mm: "웨이퍼 직경",
  Layer_Count: "레이어 수",
  Wafer_Age_Days: "웨이퍼 보관일",
  Equipment_Utilization: "설비 가동률",
  Equipment_Age_Years: "설비 노후도",
  Downtime_Minutes: "다운타임",
  Month: "월",
  Quarter: "분기",
  Remaining_Equipment_Life: "설비 잔여 수명",
  Fab_Number: "Fab",
  Equipment_Number: "설비",
  "Material_Gallium Arsenide": "소재 · GaAs",
  Material_SOI: "소재 · SOI",
  Material_Silicon: "소재 · Silicon",
  "Material_Silicon Carbide": "소재 · SiC",
  Maintenance_Normal: "유지보수 · 정상",
  Maintenance_Required: "유지보수 · 필요",
  Maintenance_Scheduled: "유지보수 · 예정",
  Day_Friday: "요일 · 금",
  Day_Monday: "요일 · 월",
  Day_Saturday: "요일 · 토",
  Day_Sunday: "요일 · 일",
  Day_Thursday: "요일 · 목",
  Day_Tuesday: "요일 · 화",
  Day_Wednesday: "요일 · 수",
  Month_Sin: "월 주기 · sin",
  Month_Cos: "월 주기 · cos",
  Hour_Sin: "시간 주기 · sin",
  Hour_Cos: "시간 주기 · cos",
};

export function featureLabel(name) {
  return FEATURE_LABELS[name] || String(name).replaceAll("_", " ");
}

export const CAUSE_LABELS = {
  "Environment: humidity": "환경 · 습도",
  "Environment: particles": "환경 · 입자 수",
  "Equipment: age": "설비 · 노후도",
  "Equipment: downtime": "설비 · 다운타임",
  "Equipment: maintenance": "설비 · 유지보수",
  "Normal variation": "정상 변동",
  "Recipe: RF power": "가상 recipe · RF Power",
  "Recipe: deposition rate": "가상 recipe · 증착률",
  "Recipe: etch rate": "가상 recipe · 식각률",
  "Recipe: gas flow": "가상 recipe · Gas Flow",
  "Recipe: pressure": "가상 recipe · 압력",
  "Recipe: temperature": "가상 recipe · 온도",
};

export function causeLabel(name) {
  return CAUSE_LABELS[name] || name;
}

