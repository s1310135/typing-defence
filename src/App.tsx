import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { FormEvent } from 'react'

type EnemyKind = 'slime' | 'goblin' | 'armor' | 'boss'
type UpgradeAction = 'unit' | 'power' | 'fireRate' | 'maxHp'
type GamePhase = 'start' | 'playing' | 'upgrade' | 'gameOver'
type StarterId = 'soldier' | 'sniper' | 'gunner'

type Enemy = {
  id: number
  kind: EnemyKind
  label: string
  word: string
  hp: number
  maxHp: number
  progress: number
  width: number
  speed: number
  attackPower: number
  baseDamage: number
  laneIndex: number
  rewardExp: number
  rewardCoin: number
}

type PendingEnemy = {
  id: number
  kind: EnemyKind
  difficultyLevel: number
}

type Soldier = {
  id: number
  slot: number
  firingUntil: number
  classId: StarterId
  label: string
  hp: number
  maxHp: number
}

type Shot = {
  id: number
  top: number
  startX: number
  endX: number
}

type UpgradeCard = {
  title: string
  description: string
  action: UpgradeAction
}

type StarterClass = {
  id: StarterId
  name: string
  trait: string
  attackPower: number
  attackInterval: number
  speedLabel: string
}

const WORD_POOLS: Record<EnemyKind, string[]> = {
  slime: ['fog', 'bat', 'gem', 'zap', 'ice', 'orb', 'sun', 'web'],
  goblin: ['shadow', 'dagger', 'hunter', 'rocket', 'thief', 'forest', 'goblin', 'silver'],
  armor: [
    'fortress',
    'guardian',
    'ironwall',
    'avalanche',
    'commander',
    'stoneguard',
    'thunderclap',
    'dragonfire',
  ],
  boss: [
    'cataclysmic',
    'chronoguardian',
    'interdimensional',
    'stormbringerking',
    'shadowreclamation',
    'ancientoverdrive',
  ],
}

const STARTER_CLASSES: StarterClass[] = [
  {
    id: 'soldier',
    name: 'Soldier',
    trait: 'バランス型',
    attackPower: 12,
    attackInterval: 900,
    speedLabel: '普通',
  },
  {
    id: 'sniper',
    name: 'Sniper',
    trait: '高火力・低速',
    attackPower: 20,
    attackInterval: 1300,
    speedLabel: '遅い',
  },
  {
    id: 'gunner',
    name: 'Gunner',
    trait: '低火力・高速',
    attackPower: 8,
    attackInterval: 520,
    speedLabel: '速い',
  },
]

const ENEMY_CONFIGS: Record<
  EnemyKind,
  {
    label: string
    hpBase: number
    hpPerWave: number
    speedBase: number
    speedPerWave: number
    rewardExp: number
    rewardCoin: number
    cardClassName: string
    hpBarClassName: string
  }
> = {
  slime: {
    label: 'Slime',
    hpBase: 16,
    hpPerWave: 4,
    speedBase: 0.22,
    speedPerWave: 0.015,
    rewardExp: 10,
    rewardCoin: 7,
    cardClassName: 'border-emerald-300/25 bg-emerald-950/85',
    hpBarClassName: 'from-emerald-400 to-lime-300',
  },
  goblin: {
    label: 'Goblin',
    hpBase: 24,
    hpPerWave: 6,
    speedBase: 0.48,
    speedPerWave: 0.025,
    rewardExp: 14,
    rewardCoin: 11,
    cardClassName: 'border-amber-300/25 bg-amber-950/80',
    hpBarClassName: 'from-amber-400 to-orange-300',
  },
  armor: {
    label: 'Armor',
    hpBase: 44,
    hpPerWave: 12,
    speedBase: 0.28,
    speedPerWave: 0.018,
    rewardExp: 20,
    rewardCoin: 16,
    cardClassName: 'border-slate-200/20 bg-slate-700/90',
    hpBarClassName: 'from-slate-200 to-slate-400',
  },
  boss: {
    label: 'Boss',
    hpBase: 120,
    hpPerWave: 28,
    speedBase: 0.24,
    speedPerWave: 0.012,
    rewardExp: 65,
    rewardCoin: 50,
    cardClassName: 'border-fuchsia-300/35 bg-fuchsia-950/85',
    hpBarClassName: 'from-fuchsia-400 to-rose-300',
  },
}

const LANE_POSITIONS = [90, 180, 270, 360]
const SOLDIER_X = 18
const DEFENSE_LINE_PROGRESS = 19
const MAX_UNITS = 4
const INITIAL_ROUND = 1
const INITIAL_STAGE = 1
const STAGES_PER_ROUND = 5
const INITIAL_BASE_HP = 100
const SOLDIER_INITIAL_HP = 30
const KILL_COIN_REWARD = 5
const COMBO_DAMAGE_THRESHOLD = 5
const COMBO_DAMAGE_MULTIPLIER = 1.5
const BOSS_ATTACK_DAMAGE = 50
const BOSS_ATTACK_INTERVAL_SECONDS = 10
const ENEMY_CONTACT_DAMAGE = 5
const UPGRADE_CARDS: UpgradeCard[] = [
  {
    title: 'Add Unit',
    description: 'Coinを使って味方を1人追加します。最大4人まで配置できます。',
    action: 'unit',
  },
  {
    title: 'Power Up',
    description: '全員の攻撃力を上げて、1回の正解で与えるダメージを増やします。',
    action: 'power',
  },
  {
    title: 'Fire Rate Up',
    description: '入力成功後の次の攻撃までの待ち時間を短くします。',
    action: 'fireRate',
  },
  {
    title: 'Max HP Up',
    description: '味方全員の最大HPと現在HPを増やして、前線を長持ちさせます。',
    action: 'maxHp',
  },
]

function getStarterClass(starterId: null | StarterId) {
  return STARTER_CLASSES.find((starter) => starter.id === starterId) ?? STARTER_CLASSES[0]
}

function createStarterSoldier(starterId: StarterId) {
  const starter = getStarterClass(starterId)

  return [
    {
      id: 1,
      slot: 0,
      firingUntil: 0,
      classId: starter.id,
      label: starter.name,
      hp: SOLDIER_INITIAL_HP,
      maxHp: SOLDIER_INITIAL_HP,
    },
  ] satisfies Soldier[]
}

function getNextAvailableSoldierSlot(soldiers: Soldier[]) {
  for (let slot = 0; slot < MAX_UNITS; slot += 1) {
    const occupied = soldiers.some((soldier) => soldier.slot === slot)

    if (!occupied) {
      return slot
    }
  }

  return null
}

function getRequiredExp(level: number) {
  return 40 + level * 20
}

function getDifficultyLevel(round: number, stage: number) {
  return (round - 1) * STAGES_PER_ROUND + stage
}

function getStageEnemyCount(stage: number, round: number) {
  if (stage === 1) {
    return 3
  }

  if (stage === 2) {
    return 5
  }

  if (stage === 3) {
    return 6 + (round - 1)
  }

  if (stage === 4) {
    return 8 + (round - 1)
  }

  return 1
}

function getEnemyKindForDifficulty(difficultyLevel: number) {
  const roll = Math.random()

  if (difficultyLevel <= 1) {
    return roll < 0.7 ? 'slime' : 'goblin'
  }

  if (difficultyLevel <= 3) {
    if (roll < 0.45) {
      return 'slime'
    }

    if (roll < 0.8) {
      return 'goblin'
    }

    return 'armor'
  }

  if (roll < 0.3) {
    return 'slime'
  }

  if (roll < 0.65) {
    return 'goblin'
  }

  return 'armor'
}

function getAvailableLane(enemies: Enemy[], soldiers: Soldier[]) {
  const occupiedLaneIndexes = enemies.map((enemy) => enemy.laneIndex)
  const activeLaneIndexes = soldiers.map((soldier) => soldier.slot)
  const availableLaneIndexes = activeLaneIndexes.filter((index) => !occupiedLaneIndexes.includes(index))

  if (availableLaneIndexes.length === 0) {
    return null
  }

  return availableLaneIndexes[Math.floor(Math.random() * availableLaneIndexes.length)]
}

function createEnemy(id: number, kind: EnemyKind, difficultyLevel: number, laneIndex: number): Enemy {
  const config = ENEMY_CONFIGS[kind]
  const wordPool = WORD_POOLS[kind]
  const word = wordPool[Math.floor(Math.random() * wordPool.length)]
  const hp = config.hpBase + difficultyLevel * config.hpPerWave + Math.floor(Math.random() * 8)

  return {
    id,
    kind,
    label: config.label,
    word,
    hp,
    maxHp: hp,
    progress: kind === 'boss' ? 74 : 92,
    width: getEnemyWidth(kind),
    speed: config.speedBase + difficultyLevel * config.speedPerWave + Math.random() * 0.04,
    attackPower: kind === 'boss' ? BOSS_ATTACK_DAMAGE : ENEMY_CONTACT_DAMAGE,
    baseDamage: getEnemyBaseDamage(kind),
    laneIndex,
    rewardExp: config.rewardExp + difficultyLevel * 2,
    rewardCoin: config.rewardCoin + difficultyLevel * 2,
  }
}

function createStagePlan(round: number, stage: number, startId: number): PendingEnemy[] {
  const difficultyLevel = getDifficultyLevel(round, stage)
  const count = getStageEnemyCount(stage, round)

  return Array.from({ length: count }, (_, index) => {
    return {
      id: startId + index,
      kind: stage === STAGES_PER_ROUND ? 'boss' : getEnemyKindForDifficulty(difficultyLevel),
      difficultyLevel,
    }
  })
}

function getUpgradeCost(action: UpgradeAction) {
  if (action === 'unit') {
    return 35
  }

  if (action === 'power') {
    return 25
  }

  if (action === 'fireRate') {
    return 25
  }

  return 30
}

function getComboMultiplier(combo: number) {
  return combo >= COMBO_DAMAGE_THRESHOLD ? COMBO_DAMAGE_MULTIPLIER : 1
}

function getEnemyWidth(kind: EnemyKind) {
  if (kind === 'boss') {
    return 18
  }

  if (kind === 'armor') {
    return 14
  }

  return 11
}

function getEnemyBaseDamage(kind: EnemyKind) {
  if (kind === 'slime') {
    return 5
  }

  if (kind === 'goblin') {
    return 8
  }

  if (kind === 'armor') {
    return 12
  }

  return 20
}

function StartScreen(props: {
  selectedStarter: null | StarterId
  onSelectStarter: (starterId: StarterId) => void
  onStartGame: () => void
}) {
  const { onSelectStarter, onStartGame, selectedStarter } = props

  return (
    <section className="flex min-h-screen items-center justify-center px-4 py-8 sm:px-6 lg:px-8">
      <div className="w-full max-w-6xl rounded-[2.5rem] border border-cyan-300/20 bg-slate-900/80 p-6 shadow-[0_0_60px_rgba(34,211,238,0.12)] backdrop-blur sm:p-8">
        <div className="text-center">
          <p className="font-mono text-xs uppercase tracking-[0.45em] text-cyan-300">
            Typing Tower Defense RPG
          </p>
          <h1 className="mt-3 text-4xl font-black text-white sm:text-5xl">Arcane Gate Defense</h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-slate-300 sm:text-lg">
            タイピングで敵を倒してゲートを守ろう
          </p>
        </div>

        <div className="mt-8 grid gap-4 lg:grid-cols-3">
          {STARTER_CLASSES.map((starter) => {
            const isSelected = selectedStarter === starter.id

            return (
              <button
                key={starter.id}
                type="button"
                onClick={() => onSelectStarter(starter.id)}
                className={`rounded-[2rem] border p-5 text-left transition ${
                  isSelected
                    ? 'border-cyan-300/60 bg-cyan-300/12 shadow-[0_0_30px_rgba(34,211,238,0.16)]'
                    : 'border-white/10 bg-white/5 hover:-translate-y-1 hover:border-cyan-300/30 hover:bg-cyan-300/8'
                }`}
              >
                <p className="font-mono text-xs uppercase tracking-[0.35em] text-cyan-300">Starter</p>
                <h2 className="mt-3 text-3xl font-black text-white">{starter.name}</h2>
                <p className="mt-2 text-sm font-bold text-amber-200">{starter.trait}</p>
                <div className="mt-5 space-y-2 text-sm text-slate-300">
                  <p>攻撃力: {starter.attackPower}</p>
                  <p>攻撃速度: {starter.speedLabel}</p>
                </div>
              </button>
            )
          })}
        </div>

        <div className="mt-8 flex justify-center">
          <button
            type="button"
            onClick={onStartGame}
            disabled={!selectedStarter}
            className="rounded-full bg-gradient-to-r from-cyan-400 to-sky-500 px-8 py-4 text-base font-black text-slate-950 transition hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(56,189,248,0.35)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Start Game
          </button>
        </div>
      </div>
    </section>
  )
}

function App() {
  const [gamePhase, setGamePhase] = useState<GamePhase>('start')
  const [selectedStarter, setSelectedStarter] = useState<null | StarterId>(null)
  const [baseHp, setBaseHp] = useState(INITIAL_BASE_HP)
  const [maxBaseHp, setMaxBaseHp] = useState(INITIAL_BASE_HP)
  const [level, setLevel] = useState(1)
  const [exp, setExp] = useState(0)
  const [coin, setCoin] = useState(0)
  const [combo, setCombo] = useState(0)
  const [round, setRound] = useState(INITIAL_ROUND)
  const [stage, setStage] = useState(INITIAL_STAGE)
  const [input, setInput] = useState('')
  const [enemies, setEnemies] = useState<Enemy[]>([])
  const [pendingEnemies, setPendingEnemies] = useState<PendingEnemy[]>([])
  const [soldiers, setSoldiers] = useState<Soldier[]>([])
  const [shots, setShots] = useState<Shot[]>([])
  const [attackPower, setAttackPower] = useState(12)
  const [attackInterval, setAttackInterval] = useState(900)
  const [bossCountdown, setBossCountdown] = useState(0)
  const [statusText, setStatusText] = useState('キャラを選んで Start Game を押してください。')

  const nextEnemyIdRef = useRef(1)
  const nextShotIdRef = useRef(1)
  const nextSoldierIdRef = useRef(2)
  const lastVolleyAtRef = useRef(0)
  const timeoutIdsRef = useRef<number[]>([])
  const waveClearedRef = useRef(false)
  const selectedStarterRef = useRef<null | StarterId>(null)
  const enemiesRef = useRef<Enemy[]>([])
  const soldiersRef = useRef<Soldier[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  const requiredExp = getRequiredExp(level)
  const activeBoss = enemies.find((enemy) => enemy.kind === 'boss') ?? null
  const bossCountdownPercent = (Math.max(0, bossCountdown) / BOSS_ATTACK_INTERVAL_SECONDS) * 100
  const activeLaneCount = soldiers.length

  const focusInputSoon = () => {
    window.setTimeout(() => {
      inputRef.current?.focus()
    }, 0)
  }

  useEffect(() => {
    selectedStarterRef.current = selectedStarter
  }, [selectedStarter])

  useEffect(() => {
    enemiesRef.current = enemies
  }, [enemies])

  useEffect(() => {
    soldiersRef.current = soldiers
  }, [soldiers])

  // setTimeout をまとめて管理しておくと、リスタート時に安全に片付けられます。
  const rememberTimeout = (callback: () => void, delay: number) => {
    const timeoutId = window.setTimeout(() => {
      callback()
      timeoutIdsRef.current = timeoutIdsRef.current.filter((id) => id !== timeoutId)
    }, delay)

    timeoutIdsRef.current.push(timeoutId)
  }

  const cleanupTimers = () => {
    timeoutIdsRef.current.forEach((id) => window.clearTimeout(id))
    timeoutIdsRef.current = []
  }

  const grantRewards = useEffectEvent((rewardExp: number, rewardCoin: number) => {
    setCoin((currentCoin) => currentCoin + rewardCoin)

    setExp((currentExp) => {
      const totalExp = currentExp + rewardExp

      if (totalExp >= requiredExp) {
        setLevel((currentLevel) => currentLevel + 1)
        setStatusText('Level Up! 強化で次のStageに備えましょう。')
        return totalExp - requiredExp
      }

      return totalExp
    })
  })

  const damageEnemy = useEffectEvent((enemyId: number, damage: number) => {
    const currentEnemy = enemiesRef.current.find((enemy) => enemy.id === enemyId)

    // すでに消えた敵には処理を走らせず、同じ敵からの二重報酬も防ぎます。
    if (!currentEnemy) {
      return
    }

    const nextHp = currentEnemy.hp - damage

    if (nextHp <= 0) {
      setEnemies((currentEnemies) => currentEnemies.filter((enemy) => enemy.id !== enemyId))
      setStatusText(`${currentEnemy.label} "${currentEnemy.word}" defeated! EXP と Coin を獲得しました。`)
      grantRewards(currentEnemy.rewardExp, KILL_COIN_REWARD)
      return
    }

    setEnemies((currentEnemies) =>
      currentEnemies.map((enemy) => (enemy.id === enemyId ? { ...enemy, hp: nextHp } : enemy)),
    )
  })

  const fireAtEnemy = useEffectEvent((enemy: Enemy) => {
    const now = Date.now()
    const activeSoldiers = soldiersRef.current

    if (now - lastVolleyAtRef.current < attackInterval) {
      setStatusText('Reloading... Fire Rate Up で次の攻撃を早くできます。')
      return
    }

    lastVolleyAtRef.current = now

    const nextCombo = combo + 1
    const comboMultiplier = getComboMultiplier(nextCombo)
    const volleyDamage = Math.round(activeSoldiers.length * attackPower * comboMultiplier)

    // 正解するたびにコンボを増やし、一定以上ならダメージ倍率を上げます。
    setCombo(nextCombo)
    setStatusText(
      comboMultiplier > 1
        ? `Combo x${nextCombo}! ${comboMultiplier}x damage for ${volleyDamage} to "${enemy.word}".`
        : `Volley fire! ${activeSoldiers.length} unit(s) dealt ${volleyDamage} damage to "${enemy.word}".`,
    )

    // 正解したら、今いる味方全員が同時に発砲するようにします。
    setSoldiers((currentSoldiers) =>
      currentSoldiers.map((soldier) => ({
        ...soldier,
        firingUntil: now + Math.max(180, attackInterval * 0.45),
      })),
    )

    const volleyShots = activeSoldiers.map((soldier) => ({
      id: nextShotIdRef.current++,
      top: LANE_POSITIONS[soldier.slot],
      startX: SOLDIER_X + 4,
      endX: Math.max(DEFENSE_LINE_PROGRESS + 4, enemy.progress),
    }))

    setShots((currentShots) => [...currentShots, ...volleyShots])

    rememberTimeout(() => {
      const shotIds = new Set(volleyShots.map((shot) => shot.id))
      setShots((currentShots) => currentShots.filter((shot) => !shotIds.has(shot.id)))
    }, 180)

    rememberTimeout(() => {
      damageEnemy(enemy.id, volleyDamage)
    }, 140)
  })

  const tickEnemies = useEffectEvent(() => {
    const laneHits: Array<{ baseDamage: number; kind: EnemyKind; laneIndex: number; word: string }> = []

    setEnemies((currentEnemies) =>
      currentEnemies.flatMap((enemy) => {
        if (enemy.kind === 'boss') {
          return [enemy]
        }

        const nextProgress = enemy.progress - enemy.speed
        const collisionLeftEdge = nextProgress - enemy.width / 2

        // 敵が味方パネル右端の防衛ラインを超えた瞬間に、拠点へ1回だけダメージを与えて消えます。
        if (collisionLeftEdge <= DEFENSE_LINE_PROGRESS) {
          laneHits.push({
            baseDamage: enemy.baseDamage,
            kind: enemy.kind,
            laneIndex: enemy.laneIndex,
            word: enemy.word,
          })
          return []
        }

        return [{ ...enemy, progress: nextProgress }]
      }),
    )

    if (laneHits.length > 0) {
      let totalBaseDamage = 0
      let totalSoldierDamage = 0
      let hitSoldier = false
      setSoldiers((prevSoldiers) => {
        const occupiedLanes = new Set(prevSoldiers.map((soldier) => soldier.slot))

        totalBaseDamage = laneHits
          .filter((hit) => !occupiedLanes.has(hit.laneIndex))
          .reduce((sum, hit) => sum + hit.baseDamage, 0)

        return prevSoldiers
          .map((soldier) => {
            const laneDamage = laneHits
              .filter((hit) => hit.laneIndex === soldier.slot)
              .reduce((sum, hit) => sum + hit.baseDamage, 0)

            if (laneDamage === 0) {
              return soldier
            }

            hitSoldier = true
            totalSoldierDamage += laneDamage

            return {
              ...soldier,
              hp: Math.max(0, soldier.hp - laneDamage),
            }
          })
          .filter((soldier) => soldier.hp > 0)
      })

      if (totalBaseDamage > 0) {
        setBaseHp((currentHp) => Math.max(0, currentHp - totalBaseDamage))
      }

      const firstHit = laneHits[0]
      setCombo(0)
      setStatusText(
        hitSoldier
          ? `${firstHit.kind} "${firstHit.word}" hit lane ${firstHit.laneIndex + 1}. Unit took ${totalSoldierDamage} damage.`
          : `${firstHit.kind} "${firstHit.word}" breached the line. Base took ${totalBaseDamage} damage.`,
      )
    }
  })

  const trySpawnEnemy = useEffectEvent(() => {
    if (pendingEnemies.length === 0) {
      return
    }

    const laneIndex = getAvailableLane(enemiesRef.current, soldiersRef.current)

    if (laneIndex === null) {
      return
    }

    const [nextEnemy, ...restEnemies] = pendingEnemies
    const spawnedEnemy = createEnemy(
      nextEnemy.id,
      nextEnemy.kind,
      nextEnemy.difficultyLevel,
      laneIndex,
    )

    setEnemies((currentEnemies) => [...currentEnemies, spawnedEnemy])
    setPendingEnemies(restEnemies)
  })

  const startStageBattle = (nextRound: number, nextStage: number) => {
    const nextStagePlan = createStagePlan(nextRound, nextStage, nextEnemyIdRef.current)

    nextEnemyIdRef.current += nextStagePlan.length
    waveClearedRef.current = false
    lastVolleyAtRef.current = 0
    setRound(nextRound)
    setStage(nextStage)
    setEnemies([])
    setPendingEnemies(nextStagePlan)
    setBossCountdown(0)
    setGamePhase('playing')
    setStatusText(
      `Round ${nextRound} Stage ${nextStage} started. Type the enemy word and defend your lanes.`,
    )
    focusInputSoon()
  }

  const startGame = () => {
    if (!selectedStarter) {
      return
    }

    cleanupTimers()
    const starter = getStarterClass(selectedStarter)

    nextEnemyIdRef.current = 1
    nextShotIdRef.current = 1
    nextSoldierIdRef.current = 2
    lastVolleyAtRef.current = 0
    waveClearedRef.current = false

    setBaseHp(INITIAL_BASE_HP)
    setMaxBaseHp(INITIAL_BASE_HP)
    setLevel(1)
    setExp(0)
    setCoin(0)
    setCombo(0)
    setRound(INITIAL_ROUND)
    setStage(INITIAL_STAGE)
    setInput('')
    setEnemies([])
    setPendingEnemies([])
    setShots([])
    setBossCountdown(0)
    setAttackPower(starter.attackPower)
    setAttackInterval(starter.attackInterval)
    setSoldiers(createStarterSoldier(selectedStarter))

    // Start Game が押されるまでは敵もStageも動かしません。
    startStageBattle(INITIAL_ROUND, INITIAL_STAGE)
  }

  const startNextStage = () => {
    if (stage >= STAGES_PER_ROUND) {
      startStageBattle(round + 1, 1)
      return
    }

    startStageBattle(round, stage + 1)
  }

  const applyUpgrade = (action: UpgradeAction) => {
    const cost = getUpgradeCost(action)

    if (coin < cost) {
      return
    }

    if (action === 'unit') {
      if (soldiers.length >= MAX_UNITS) {
        return
      }

      const starter = getStarterClass(selectedStarterRef.current)
      const nextSlot = getNextAvailableSoldierSlot(soldiers)

      if (nextSlot === null) {
        return
      }

      setCoin((currentCoin) => currentCoin - cost)
      setSoldiers((currentSoldiers) => [
        ...currentSoldiers,
        {
          id: nextSoldierIdRef.current++,
          slot: nextSlot,
          firingUntil: 0,
          classId: starter.id,
          label: starter.name,
          hp: SOLDIER_INITIAL_HP,
          maxHp: SOLDIER_INITIAL_HP,
        },
      ])
      setStatusText(`Add Unit! Lane ${nextSlot + 1} に新しい味方が加わりました。`)
      return
    }

    if (action === 'power') {
      setCoin((currentCoin) => currentCoin - cost)
      setAttackPower((currentPower) => currentPower + 5)
      setStatusText('Power Up! 全員の攻撃力が上がりました。')
      return
    }

    if (action === 'fireRate') {
      setCoin((currentCoin) => currentCoin - cost)
      setAttackInterval((currentInterval) => Math.max(250, currentInterval - 120))
      setStatusText('Fire Rate Up! 攻撃速度が上がりました。')
      return
    }

    setCoin((currentCoin) => currentCoin - cost)
    setMaxBaseHp((currentMaxHp) => currentMaxHp + 20)
    setBaseHp((currentHp) => currentHp + 20)
    setStatusText('Max HP Up! Base の耐久力が上がりました。')
  }

  const resetToStart = () => {
    cleanupTimers()
    nextEnemyIdRef.current = 1
    nextShotIdRef.current = 1
    nextSoldierIdRef.current = 2
    lastVolleyAtRef.current = 0
    waveClearedRef.current = false

    setGamePhase('start')
    setSelectedStarter(null)
    setBaseHp(INITIAL_BASE_HP)
    setMaxBaseHp(INITIAL_BASE_HP)
    setLevel(1)
    setExp(0)
    setCoin(0)
    setCombo(0)
    setRound(INITIAL_ROUND)
    setStage(INITIAL_STAGE)
    setInput('')
    setEnemies([])
    setPendingEnemies([])
    setSoldiers([])
    setShots([])
    setBossCountdown(0)
    setAttackPower(12)
    setAttackInterval(900)
    setStatusText('キャラを選んで Start Game を押してください。')
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (gamePhase !== 'playing') {
      return
    }

    const typedWord = input.trim().toLowerCase()

    if (!typedWord) {
      return
    }

    const targetEnemy = [...enemies]
      .filter((enemy) => enemy.word === typedWord)
      .sort((a, b) => a.progress - b.progress)[0]

    if (!targetEnemy) {
      setCombo(0)
      setStatusText(`"${typedWord}" は今いる敵と一致しませんでした。`)
      setInput('')
      return
    }

    fireAtEnemy(targetEnemy)
    setInput('')
    focusInputSoon()
  }

  // playing に入ったタイミングや Stage が切り替わったタイミングで入力欄へ戻します。
  useEffect(() => {
    if (gamePhase === 'playing') {
      focusInputSoon()
    }
  }, [gamePhase, round, stage])

  // gamePhase が playing のときだけ、敵の前進を進めます。
  useEffect(() => {
    if (gamePhase !== 'playing') {
      return
    }

    const intervalId = window.setInterval(() => {
      tickEnemies()
    }, 60)

    return () => window.clearInterval(intervalId)
  }, [gamePhase, tickEnemies])

  useEffect(() => {
    if (gamePhase !== 'playing') {
      return
    }

    trySpawnEnemy()

    const intervalId = window.setInterval(() => {
      trySpawnEnemy()
    }, 700)

    return () => window.clearInterval(intervalId)
  }, [gamePhase, pendingEnemies.length, trySpawnEnemy])

  // ボスは前進せず、10秒ごとに拠点へ強攻撃を放ちます。
  useEffect(() => {
    if (gamePhase !== 'playing' || !activeBoss) {
      setBossCountdown(0)
      return
    }

    setBossCountdown(BOSS_ATTACK_INTERVAL_SECONDS)
    setStatusText(
      `Boss battle! Defeat "${activeBoss.word}" within ${BOSS_ATTACK_INTERVAL_SECONDS} seconds.`,
    )

    const intervalId = window.setInterval(() => {
      setBossCountdown((currentCountdown) => {
        if (currentCountdown <= 1) {
          setBaseHp((currentHp) => Math.max(0, currentHp - BOSS_ATTACK_DAMAGE))
          setCombo(0)
          setStatusText(
            `Boss attack! Base took ${BOSS_ATTACK_DAMAGE} damage. Another ${BOSS_ATTACK_INTERVAL_SECONDS}-second countdown begins.`,
          )
          return BOSS_ATTACK_INTERVAL_SECONDS
        }

        return currentCountdown - 1
      })
    }, 1000)

    return () => window.clearInterval(intervalId)
  }, [activeBoss?.id, activeBoss?.word, gamePhase])

  useEffect(() => {
    if (gamePhase !== 'start' && gamePhase !== 'gameOver' && baseHp <= 0) {
      setGamePhase('gameOver')
      setStatusText('Game Over... The base has fallen.')
    }
  }, [baseHp, gamePhase])

  // そのStageで出る敵をすべて処理し、盤面が空になったらStageクリアです。
  useEffect(() => {
    if (gamePhase !== 'playing' || waveClearedRef.current || pendingEnemies.length > 0 || enemies.length > 0) {
      return
    }

    waveClearedRef.current = true
    setGamePhase('upgrade')
    setStatusText(`Stage ${stage} cleared! Coin を使って次のStageに備えてください。`)
  }, [enemies.length, gamePhase, pendingEnemies.length, stage])

  // アンマウント時にタイマーを消しておくと、不要な更新を防げます。
  useEffect(() => cleanupTimers, [])

  if (gamePhase === 'start') {
    return (
      <main className="min-h-screen bg-[radial-gradient(circle_at_top,_#3a1f5d_0%,_#1a1232_35%,_#090d18_100%)] text-slate-100">
        <StartScreen
          selectedStarter={selectedStarter}
          onSelectStarter={setSelectedStarter}
          onStartGame={startGame}
        />
      </main>
    )
  }

  return (
    <main className="min-h-screen overflow-y-auto bg-[radial-gradient(circle_at_top,_#3a1f5d_0%,_#1a1232_35%,_#090d18_100%)] text-slate-100">
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-3 py-3 sm:px-4 sm:py-3 lg:px-5">
        <section className="mb-3 rounded-3xl border border-cyan-400/20 bg-slate-900/75 p-3 shadow-[0_0_40px_rgba(34,211,238,0.12)] backdrop-blur">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.4em] text-cyan-300">
                Typing Tower Defense RPG
              </p>
              <h1 className="text-xl font-black tracking-wide text-white sm:text-2xl">
                Arcane Gate Defense
              </h1>
            </div>

            <button
              type="button"
              onClick={resetToStart}
              className="rounded-full border border-amber-300/40 bg-amber-300/10 px-3 py-1.5 text-sm font-bold text-amber-100 transition hover:-translate-y-0.5 hover:bg-amber-300/20"
            >
              Restart
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {[
              { label: 'Base HP', value: `${baseHp}/${maxBaseHp}`, accent: 'text-rose-300' },
              { label: 'Level', value: level, accent: 'text-violet-200' },
              { label: 'EXP', value: `${exp}/${requiredExp}`, accent: 'text-cyan-300' },
              { label: 'Coin', value: coin, accent: 'text-amber-200' },
              { label: 'Combo', value: combo, accent: 'text-emerald-300' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5"
              >
                <p className="text-xs uppercase tracking-[0.35em] text-slate-400">{item.label}</p>
                <p className={`mt-1 text-xl font-black ${item.accent}`}>{item.value}</p>
              </div>
            ))}
          </div>

          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-300 to-emerald-300 transition-[width]"
              style={{ width: `${Math.min(100, (exp / requiredExp) * 100)}%` }}
            />
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <span className="rounded-full border border-fuchsia-300/30 bg-fuchsia-300/10 px-3 py-2 font-mono text-xs uppercase tracking-[0.3em] text-fuchsia-200">
              Round {round}
            </span>
            <span className="rounded-full border border-cyan-300/30 bg-cyan-300/10 px-3 py-2 font-mono text-xs uppercase tracking-[0.3em] text-cyan-200">
              Stage {stage}/{STAGES_PER_ROUND}
            </span>
            {activeBoss && (
              <span className="rounded-full border border-rose-300/30 bg-rose-300/10 px-3 py-2 font-mono text-xs uppercase tracking-[0.3em] text-rose-200">
                Boss Attack In {bossCountdown}s
              </span>
            )}
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-2 font-mono text-xs uppercase tracking-[0.3em] text-slate-300">
              Active Lanes {activeLaneCount}/{MAX_UNITS}
            </span>
          </div>

          {activeBoss && (
            <div className="mt-3 rounded-2xl border border-rose-300/30 bg-rose-300/10 px-3 py-2.5">
              <div className="mb-2 flex items-center justify-between gap-3">
                <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-rose-200">
                  Boss Attack Countdown
                </p>
                <p className="font-mono text-sm font-black text-rose-100">{bossCountdown}s</p>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-slate-950/80">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-rose-500 via-orange-400 to-amber-300 transition-[width] duration-1000"
                  style={{ width: `${bossCountdownPercent}%` }}
                />
              </div>
            </div>
          )}
        </section>

        <section className="relative flex-1 overflow-hidden rounded-[2rem] border border-fuchsia-400/20 bg-slate-950/70 p-3 shadow-[inset_0_0_80px_rgba(168,85,247,0.14)]">
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,rgba(255,255,255,0.06)_1px,transparent_1px)] bg-[length:100%_90px] opacity-20" />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(56,189,248,0.15),transparent_30%),radial-gradient(circle_at_80%_0%,rgba(244,114,182,0.18),transparent_30%),radial-gradient(circle_at_50%_100%,rgba(250,204,21,0.12),transparent_26%)]" />

          <div className="relative mb-3 flex h-[clamp(420px,55vh,560px)] min-h-[420px] overflow-hidden rounded-[1.5rem] border border-white/10 bg-slate-900/70">
            <div className="relative z-20 flex w-[22%] flex-col border-r border-cyan-300/20 bg-slate-950/85 p-3">
              <div className="flex-1 rounded-2xl border border-white/10 bg-white/5 p-2.5">
                <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-amber-200">Allies</p>
                <div className="mt-2.5 flex flex-col gap-2">
                  {Array.from({ length: MAX_UNITS }, (_, index) => {
                    const soldier = soldiers.find((currentSoldier) => currentSoldier.slot === index)
                    const isFiring = soldier ? Date.now() < soldier.firingUntil : false

                    return (
                      <div
                        key={index}
                        className={`rounded-2xl border px-2.5 py-2 transition ${
                          soldier
                            ? 'border-amber-200/40 bg-amber-300/10 text-amber-100'
                            : 'border-slate-700 bg-slate-900/70 text-slate-500'
                        }`}
                      >
                        <p className="font-mono text-[10px] uppercase tracking-[0.25em]">
                          Lane {index + 1}
                        </p>
                        <div className="mt-1.5 flex items-center gap-2.5">
                          <div
                            className={`flex h-8 w-8 items-center justify-center rounded-full border border-amber-200/50 bg-gradient-to-br from-amber-200 to-orange-400 text-sm font-black text-slate-900 transition ${
                              soldier && isFiring ? 'scale-110' : ''
                            } ${!soldier ? 'opacity-20 grayscale' : ''}`}
                          >
                            S
                          </div>
                          <div>
                            <p className="text-xs font-bold sm:text-sm">{soldier ? soldier.label : 'Empty'}</p>
                            {soldier && <p className="text-xs text-amber-200">{soldier.classId}</p>}
                          </div>
                        </div>
                        {soldier && (
                          <div className="mt-2">
                            <div className="mb-1 grid grid-cols-2 gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-amber-100">
                              <div className="rounded-lg border border-white/10 bg-black/15 px-2 py-1">
                                <p className="text-[9px] text-amber-200/80">Power</p>
                                <p className="mt-0.5 text-xs font-black text-white">{attackPower}</p>
                              </div>
                              <div className="rounded-lg border border-white/10 bg-black/15 px-2 py-1">
                                <p className="text-[9px] text-amber-200/80">HP</p>
                                <p className="mt-0.5 text-xs font-black text-white">
                                  {soldier.hp}/{soldier.maxHp}
                                </p>
                              </div>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-slate-950/80">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-lime-300 transition-[width]"
                                style={{ width: `${Math.max(0, (soldier.hp / soldier.maxHp) * 100)}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="relative flex-1">
              <div
                className="pointer-events-none absolute inset-y-0 z-10 border-l border-dashed border-rose-300/35"
                style={{ left: `${DEFENSE_LINE_PROGRESS}%` }}
              />

              {shots.map((shot) => (
                <div
                  key={shot.id}
                  className="laser-beam absolute z-30 h-1 rounded-full bg-gradient-to-r from-amber-200 via-orange-300 to-rose-300"
                  style={{
                    left: `${shot.startX}%`,
                    top: `${shot.top}px`,
                    width: `${Math.max(4, shot.endX - shot.startX)}%`,
                  }}
                />
              ))}

              {enemies.map((enemy) => (
                <div
                  key={enemy.id}
                  className={`absolute z-20 -translate-x-1/2 -translate-y-1/2 rounded-2xl border p-2 text-center shadow-[0_10px_30px_rgba(15,23,42,0.55)] transition-[left] duration-75 ${ENEMY_CONFIGS[enemy.kind].cardClassName}`}
                  style={{
                    left: `${enemy.progress}%`,
                    top: `${LANE_POSITIONS[enemy.laneIndex]}px`,
                    width: `${enemy.width}%`,
                  }}
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <p className="rounded-full border border-white/10 bg-black/20 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.25em] text-slate-200">
                      {enemy.label}
                    </p>
                    <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-slate-300">
                      {enemy.kind === 'boss'
                        ? `ATK ${Math.max(1, bossCountdown)}s`
                        : `ATK ${ENEMY_CONTACT_DAMAGE}`}
                    </p>
                  </div>
                  <p className="mb-1 break-all text-sm font-black tracking-wide text-rose-100">
                    {enemy.word}
                  </p>
                  {enemy.kind === 'boss' && (
                    <div className="mb-1.5">
                      <div className="mb-1 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.25em] text-rose-200">
                        <span>Attack</span>
                        <span>{bossCountdown}s</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-950">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-rose-500 via-orange-400 to-amber-300 transition-[width] duration-1000"
                          style={{ width: `${bossCountdownPercent}%` }}
                        />
                      </div>
                    </div>
                  )}
                  <div className="mb-1 h-2 overflow-hidden rounded-full bg-slate-950">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${ENEMY_CONFIGS[enemy.kind].hpBarClassName}`}
                      style={{ width: `${Math.max(0, (enemy.hp / enemy.maxHp) * 100)}%` }}
                    />
                  </div>
                  <p className="font-mono text-xs text-slate-300">
                    HP {Math.max(0, enemy.hp)}/{enemy.maxHp}
                  </p>
                </div>
              ))}

              <div className="absolute bottom-3 right-3 rounded-full border border-white/10 bg-slate-950/70 px-3 py-1.5 font-mono text-xs uppercase tracking-[0.3em] text-slate-300">
                Enemies {enemies.length}
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="relative z-10 flex flex-col gap-2 md:flex-row">
            <input
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value.toLowerCase())}
              placeholder="enemy word..."
              disabled={gamePhase !== 'playing'}
              className="flex-1 rounded-2xl border border-cyan-300/20 bg-slate-950/80 px-4 py-3 text-base font-semibold text-white outline-none transition placeholder:text-slate-500 focus:border-cyan-300/60 focus:ring-4 focus:ring-cyan-300/15 disabled:cursor-not-allowed disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={gamePhase !== 'playing'}
              className="rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-500 px-6 py-3 text-sm font-black text-slate-950 transition hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(56,189,248,0.35)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Attack
            </button>
          </form>

          <div className="relative z-10 mt-3 flex flex-col gap-2 rounded-2xl border border-white/10 bg-black/20 p-3 lg:flex-row lg:items-center lg:justify-between">
            <p className="text-sm leading-5 text-slate-200">{statusText}</p>
            <div className="flex flex-wrap gap-2 text-xs font-bold uppercase tracking-[0.25em] text-slate-300">
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-2">
                Lanes {activeLaneCount}
              </span>
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-2">
                Fire Rate {attackInterval}ms
              </span>
            </div>
          </div>

          {gamePhase === 'upgrade' && (
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/82 p-4 backdrop-blur-sm">
              <div className="w-full max-w-5xl rounded-[2rem] border border-violet-300/20 bg-slate-900/95 p-5 shadow-[0_0_60px_rgba(168,85,247,0.22)]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs uppercase tracking-[0.4em] text-violet-300">
                      Stage Clear
                    </p>
                    <h2 className="mt-2 text-3xl font-black text-white">強化フェーズ</h2>
                    <p className="mt-2 text-slate-300">
                      Coin を使って次のStageに備えてください。購入後に Start Next Stage を押します。
                    </p>
                  </div>
                  <div className="rounded-2xl border border-amber-300/20 bg-amber-300/10 px-4 py-3 text-center">
                    <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-amber-200">Coin</p>
                    <p className="mt-1 text-2xl font-black text-amber-100">{coin}</p>
                  </div>
                </div>

                <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  {UPGRADE_CARDS.map((card) => {
                    const cost = getUpgradeCost(card.action)
                    const isAtMaxUnits = card.action === 'unit' && soldiers.length >= MAX_UNITS
                    const disabled = coin < cost || isAtMaxUnits

                    return (
                      <button
                        key={card.action}
                        type="button"
                        onClick={() => applyUpgrade(card.action)}
                        disabled={disabled}
                        className="rounded-3xl border border-white/10 bg-white/5 p-4 text-left transition hover:-translate-y-1 hover:border-cyan-300/40 hover:bg-cyan-300/10 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <p className="font-mono text-xs uppercase tracking-[0.3em] text-cyan-300">
                          Cost {cost}
                        </p>
                        <h3 className="mt-3 text-2xl font-black text-white">{card.title}</h3>
                        <p className="mt-3 text-sm leading-6 text-slate-300">{card.description}</p>
                        {isAtMaxUnits && (
                          <p className="mt-3 text-xs font-bold uppercase tracking-[0.2em] text-rose-300">
                            Max units reached
                          </p>
                        )}
                        {coin < cost && !isAtMaxUnits && (
                          <p className="mt-3 text-xs font-bold uppercase tracking-[0.2em] text-amber-300">
                            Need {cost} Coin
                          </p>
                        )}
                      </button>
                    )
                  })}
                </div>

                <div className="mt-6 flex justify-end">
                  <button
                    type="button"
                    onClick={startNextStage}
                    className="rounded-full bg-gradient-to-r from-emerald-300 to-cyan-300 px-6 py-3 text-base font-black text-slate-950 transition hover:-translate-y-0.5"
                  >
                    Start Next Stage
                  </button>
                </div>
              </div>
            </div>
          )}

          {gamePhase === 'gameOver' && (
            <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
              <div className="w-full max-w-xl rounded-[2rem] border border-rose-300/20 bg-slate-900/95 p-8 text-center shadow-[0_0_60px_rgba(251,113,133,0.18)]">
                <p className="font-mono text-xs uppercase tracking-[0.4em] text-rose-300">
                  Mission Failed
                </p>
                <h2 className="mt-3 text-4xl font-black text-white">Game Over</h2>
                <p className="mt-4 text-slate-300">
                  Round {round} Stage {stage} / Level {level} / Coin {coin} / Surviving Lanes {activeLaneCount}
                </p>
                <button
                  type="button"
                  onClick={resetToStart}
                  className="mt-6 rounded-full bg-gradient-to-r from-rose-400 to-orange-300 px-6 py-3 text-base font-black text-slate-950 transition hover:-translate-y-0.5"
                >
                  Back To Start
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}

export default App
