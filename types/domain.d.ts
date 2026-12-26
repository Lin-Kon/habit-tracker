/* Canonical ambient type contracts for Life OS (state v7, Vault Format v3, Store rev manifest).
   Zero runtime cost; consumed by editors and future `tsc --noEmit --checkJs` runs.
   Source code and tests remain authoritative if a contract ever diverges. */

declare namespace LifeOS {
  type IsoDate = string;     // YYYY-MM-DD
  type IsoDateTime = string; // ISO-8601 timestamp
  type ClockHHMM = string;   // 24h "HH:MM"

  /** AES-256-GCM encrypted blob stored on disk when Vault Format v3 is enabled. */
  interface VaultBlob {
    iv: string; // base64 12-byte IV
    ct: string; // base64 ciphertext
  }

  /** Encrypted Vault header stored at `state.settings.vault`. */
  interface VaultEnvelope {
    v: 1 | 2 | 3;
    iter: number;
    salt: string;
    check: VaultBlob;
    wrapP: VaultBlob;
    wrapR: VaultBlob;
  }

  /** Field that is plaintext when Vault is off, or a VaultBlob when Vault v3 is active. */
  type VaultProtected<T extends string = string> = T | VaultBlob;

  /** Cloud backup encrypted snapshot envelope (PBKDF2-SHA256 + AES-256-GCM). */
  interface BackupEnvelope {
    v: 1;
    iter: number;
    salt: string;
    iv: string;
    ct: string;
  }

  type HabitType = "yes" | "num" | "time" | "group";
  type HabitTier = "anchor" | "growth" | "optional";
  type HabitVisibility = "private" | "partners" | "public";

  interface HabitFreq {
    t: "daily" | "weekdays" | "weekends" | "days" | "weekly";
    days?: number[];
    n?: number;
  }

  interface HabitSlot {
    id: string;
    name: string;
    by?: string;
  }

  interface TimerEntry {
    t: ClockHHMM | "";
    d: number;
    man?: 1;
    c?: 1;
  }

  interface Habit {
    id: string;
    name: string;
    type: HabitType;
    cat: string;
    color: string;
    created: IsoDate;
    cycles: number;
    tier?: HabitTier;
    visibility?: HabitVisibility;
    desc?: string;
    icon?: string;
    parent?: string;
    unit?: string;
    mpu?: number;
    target?: number | ClockHHMM;
    tiny?: number;
    freq?: HabitFreq;
    by?: string;
    slots?: HabitSlot[];
    need?: number;
    archived?: boolean;
    arch?: boolean;
    timer?: boolean;
    step?: string;
    done: Record<IsoDate, number | ClockHHMM | Record<string, number>>;
    skip?: Record<IsoDate, 1>;
    notes: Record<IsoDate, VaultProtected>;
    ent?: Record<IsoDate, TimerEntry[]>;
  }

  interface Category {
    id: string;
    name: string;
    color: string;
    icon?: string;
  }

  interface MoodCheckIn {
    at: IsoDateTime;
    mood: 1 | 2 | 3 | 4 | 5;
    energy: 1 | 2 | 3 | 4 | 5;
    tags: string[];
  }

  interface MoodEntry {
    date: IsoDate;
    at: IsoDateTime;
    mood: 1 | 2 | 3 | 4 | 5;
    energy: 1 | 2 | 3 | 4 | 5;
    tags: string[];
    note: VaultProtected;
    checkIns: MoodCheckIn[];
  }

  interface Liking {
    id: string;
    category: string;
    label: string;
    weight: 1 | 2 | 3 | 4 | 5;
  }

  type ConsequenceType = "habit_cooldown" | "timer_freeze";

  interface PromiseEvidence {
    maxTarget: number;
    baselineEffort: number;
    sampleSize: number;
    evidenceLevel: "starter" | "early" | "moderate" | "strong";
  }

  interface PromiseRecord {
    id: string;
    title: string;
    target: number;
    progress: number;
    periodDays: number;
    startDate: IsoDate;
    endDate: IsoDate;
    consequenceType: ConsequenceType;
    consequenceLabel: string;
    consequenceDays: number;
    consentAcknowledged: boolean;
    status: "active" | "kept" | "missed" | "forgiven";
    evidenceSnapshot?: PromiseEvidence;
  }

  interface CooldownRecord {
    type: ConsequenceType;
    label: string;
    startsOn: IsoDate;
    endsOn: IsoDate;
    reason: string;
  }

  type HorizonPeriod = "daily" | "weekly" | "monthly" | "yearly";

  interface PeriodReflection {
    id: string;
    period: HorizonPeriod;
    periodKey: string;
    text: VaultProtected;
    whatMattered: VaultProtected;
    learned: VaultProtected;
    next: string;
    goalId: string | null;
    taskId: string | null;
    habitId: string | null;
    createdAt: IsoDateTime;
    updatedAt: IsoDateTime;
  }

  interface PeriodPlan {
    id: string;
    period: HorizonPeriod;
    periodKey: string;
    title: string;
    priorities: string[];
    notes: string;
    goalIds: string[];
    taskIds: string[];
    habitIds: string[];
    knowledgeIds: string[];
    status: "draft" | "approved" | "archived";
    createdAt: IsoDateTime;
    updatedAt: IsoDateTime;
  }

  interface Friend {
    id: string;
    name: string;
    emoji: string;
    style: string;
    line: string;
    visits?: number;
    lastSeenAt?: IsoDateTime;
  }

  interface FriendMessage {
    id: string;
    friendId: string;
    from: "user" | "friend";
    text: VaultProtected;
    intent?: string;
    at: IsoDateTime;
  }

  interface KnowledgeApplication {
    at: IsoDateTime;
    note: string;
    goalId: string | null;
    taskId?: string | null;
  }

  interface PalaceLink {
    palaceId: string;
    roomId: string;
    locusId: string;
  }

  interface KnowledgeItem {
    id: string;
    kind: "idea" | "link" | "technique" | "quote";
    title: string;
    summary: string;
    notes: VaultProtected;
    source: string;
    url: string | null;
    platform: string | null;
    domain: string | null;
    publishedAt: IsoDate | null;
    tags: string[];
    relatedIds: string[];
    listIds: string[];
    autoListEnabled: boolean;
    autoListIds: string[];
    visibility: "private" | "shareable";
    origin: "user" | "coach";
    goalId: string | null;
    taskId: string | null;
    palaceLink: PalaceLink | null;
    createdAt: IsoDateTime;
    updatedAt: IsoDateTime;
    recallCount: number;
    lastRecalledAt: IsoDateTime | null;
    lastRecallQuality: number | null;
    applications: KnowledgeApplication[];
    appliedAt: IsoDateTime | null;
    applicationNote: string;
  }

  type PropKind =
    | "bookshelf" | "lamp" | "chair" | "table" | "plant" | "photo"
    | "clock" | "radio" | "kettle" | "piano" | "rug" | "skylight";

  interface PalaceProp {
    id: string;
    kind: PropKind;
    label: string;
    x: number;
    y: number;
  }

  interface PalaceLocus {
    id: string;
    anchor: string;
    cue: string;
    fact: string;
    factCustomized?: boolean;
    knowledgeId?: string | null;
    propId?: string | null;
    x?: number;
    y?: number;
    reps: number;
    interval: number;
    ease: number;
    due: IsoDate;
  }

  interface PalaceRoom {
    id: string;
    name: string;
    color?: string;
    props: PalaceProp[];
    loci: PalaceLocus[];
  }

  interface PalaceAttribution {
    creatorName: string;
    creatorHandle: string;
    sourcePalaceId: string | null;
    createdAt: string | null;
    exportedAt: string | null;
    importedAt: string | null;
    isSharedCopy: boolean;
    originApp: string;
    note: string;
  }

  interface MemoryPalace {
    id: string;
    name: string;
    theme: string;
    subtitle: string;
    era: string;
    location: string;
    story: string;
    visibility: "private" | "family";
    attribution: PalaceAttribution | null;
    rooms: PalaceRoom[];
    createdAt: IsoDate;
  }

  interface ReviewProposal {
    id: string;
    kind: string;
    habitId: string;
    title: string;
    reason: string;
    suggestedTarget: number;
    status: "pending" | "approved" | "dismissed" | "rejected";
  }

  interface ReviewRecord {
    id: string;
    period: "weekly" | "monthly" | "yearly";
    label: string;
    headline: string;
    totalCompletions: number;
    roughDays: number;
    avgMood: number | null;
    wins: Array<{ id: string; name: string; doneCount: number; rate: number }>;
    blindSpots: Array<{ id: string; name: string; doneCount: number; rate: number }>;
    proposals: ReviewProposal[];
    dismissed?: boolean;
  }

  interface ShareSlices {
    habits: boolean;
    goals: boolean;
    mood: boolean;
    reflections: boolean;
  }

  interface AccountState {
    enabled: boolean;
    userId: string | null;
    handle: string | null;
    backupEnabled: boolean;
    shareSlices: ShareSlices;
    lastSyncAt: number | null;
  }

  interface CircleMember {
    id: string;
    name: string;
    relationship: string;
    handle: string | null;
    notes: string;
    status: "invited" | "connected";
    editableByRecipient: boolean;
    createdAt: number | null;
  }

  interface CircleSuggestion {
    id: string;
    fromName: string;
    fromHandle: string | null;
    name: string;
    cat: string;
    type: "yes" | "num" | "time";
    unit: string;
    goal?: number;
    freq: HabitFreq;
    note: string;
    status: "pending" | "accepted" | "declined";
  }

  interface CirclesState {
    members: CircleMember[];
    incomingSuggestions: CircleSuggestion[];
  }

  interface MentorState {
    persona: string;
    tone: string;
    closeness: number;
    honesty: number;
    sharedSecretsCount: number;
    unlockedCompanions: string[];
  }

  interface BaseProgressionState {
    xp: number;
    level: number;
    upgrades: string[];
    unlocks: string[];
  }

  interface FocusModeState {
    active: boolean;
    until: IsoDateTime | null;
    label: string;
    allowUrgent: boolean;
  }

  interface PetState {
    type: "cat" | "dog" | "snake" | "bird";
    name: string;
    mood: string;
    careCount: number;
  }

  interface GardenState {
    species: "oak" | "cherry" | "willow" | "pine";
    stage: number;
    water: number;
    sunlight: number;
    nutrients: number;
    roots: number;
    lastReason: string;
    history: Array<Record<string, unknown>>;
    pet: PetState;
    petBondPoints?: number;
  }

  interface StoreManifest {
    v: number;
    rev: number;
    keys: string[];
    lastChanged: string[];
    writer: string;
  }

  interface StoreConflictInfo {
    localRev: number;
    remoteRev: number;
    overlap: string[];
    changed: string[];
    remoteKeys: string[];
  }

  type MediaKind = "image" | "audio" | "sprite" | "pack";

  /** Lightweight metadata reference stored in state.* (binary lives in OPFS/IDB media-store). */
  interface MediaRef {
    id: string; // "sha256:<hex64>"
    kind: MediaKind;
    mime: string;
    bytes: number;
    encrypted: boolean;
    ownerSlice: string;
    ownerId: string;
    alt: string;
    createdAt: IsoDateTime;
    width?: number;
    height?: number;
    durationSec?: number;
    thumbId?: string;
  }

  interface MediaRecord extends MediaRef {
    backend: "opfs" | "idb";
    iv?: string;
  }

  interface MediaGcPlan {
    deleteIds: string[];
    keptOrphanIds: string[];
    reclaimBytes: number;
  }

  interface DomainEvent<T = unknown> {
    type: string;
    data?: T;
    command?: string;
    at?: IsoDateTime;
  }

  interface CommandContext {
    type: string;
    meta: Record<string, unknown>;
    emit: (type: string, data?: unknown) => void;
  }

  interface CommandResult<T = unknown> {
    ok: boolean;
    error?: string;
    skipCommit?: boolean;
    result?: T;
    events?: DomainEvent[];
  }

  interface AppState {
    v: 7;
    habits: Habit[];
    cats: Category[];
    badges: Record<string, IsoDate>;
    plan: Record<string, string>;
    reflections: Record<string, VaultProtected>;
    rough: Record<IsoDate, 1 | 2>;
    rest: Record<IsoDate, string[]>;
    adjLog: Array<Record<string, unknown>>;
    periods: Array<{ id: string; name: string; from: ClockHHMM; to: ClockHHMM }> | null;
    profile: Record<string, unknown> | null;
    moodLogs: MoodEntry[];
    likings: Liking[];
    promises: PromiseRecord[];
    cooldowns: CooldownRecord[];
    memoryPalaces: MemoryPalace[];
    reviews: ReviewRecord[];
    notifications: Array<Record<string, unknown>>;
    tasks: Array<Record<string, unknown>>;
    knowledgeBank: KnowledgeItem[];
    friends: Friend[];
    friendMessages: FriendMessage[];
    periodReflections: PeriodReflection[];
    periodPlans: PeriodPlan[];
    experiments: Array<Record<string, unknown>>;
    garden: GardenState;
    focusMode: FocusModeState;
    mentorState: MentorState;
    baseProgression: BaseProgressionState;
    account: AccountState;
    circles: CirclesState;
    routine: { blocks: Array<Record<string, unknown>>; bufferPct: number; setupDismissed: boolean };
    cosmetics: Record<string, unknown>;
    settings: Record<string, unknown> & { vault?: VaultEnvelope };
  }
}
