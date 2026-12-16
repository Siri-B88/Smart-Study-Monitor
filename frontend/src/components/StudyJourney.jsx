
import {
  useRef,
  useState,
  useLayoutEffect
} from "react";

import {
  Sprout,
  BookOpen,
  Star,
  Compass,
  Flower2,
  Trophy,
  Lock,
  Sparkles,
  CheckCircle2,
  Timer,
  CalendarDays,
  Flag,
  Award,
  Map,
  Heart
} from "lucide-react";

import "./StudyJourney.css";


// ==========================================
// ACHIEVEMENT ICONS
// ==========================================

const badgeIcons = {
  first_step: Sprout,
  focused_mind: BookOpen,
  goal_getter: Star,
  explorer: Compass,
  growing: Flower2,
  milestone: Trophy
};


// ==========================================
// LEVEL TITLES
// ==========================================

const levelTitles = [
  "Little Explorer",
  "Curious Learner",
  "Knowledge Explorer",
  "Skill Builder",
  "Confident Learner",
  "Knowledge Seeker",
  "Creative Thinker",
  "Learning Adventurer",
  "Wise Explorer",
  "Knowledge Champion"
];

function getLevelTitle(level) {
  return levelTitles[
    Math.min(
      Math.max(level - 1, 0),
      levelTitles.length - 1
    )
  ];
}


// ==========================================
// ROAD GEOMETRY
// ==========================================

const ROAD_PATH =
  "M55 260 C55 125 260 310 290 155 " +
  "S480 60 540 130 S720 155 750 45";


// ==========================================
// ADVENTURE MAP
// ==========================================

function AdventureMap({ progress }) {

  const roadRef = useRef(null);

  const previousProgress = useRef(null);

  const safeProgress = Math.min(
    100,
    Math.max(0, Number(progress) || 0)
  );

  const [carPosition, setCarPosition] = useState({
    x: 55,
    y: 260,
    angle: 0
  });


  // ========================================
  // ACCURATE CAR POSITION AND ANIMATION
  // ========================================

  useLayoutEffect(() => {

    const road = roadRef.current;

    if (!road) return;

    const totalLength = road.getTotalLength();

    let animationFrame;

    function updatePosition(value) {

      const distance =
        totalLength * value / 100;

      const point =
        road.getPointAtLength(distance);

      const before =
        road.getPointAtLength(
          Math.max(0, distance - 1)
        );

      const after =
        road.getPointAtLength(
          Math.min(totalLength, distance + 1)
        );

      const angle =
        Math.atan2(
          after.y - before.y,
          after.x - before.x
        ) * 180 / Math.PI;

      setCarPosition({
        x: point.x,
        y: point.y,
        angle
      });

      previousProgress.current = value;
    }


    // Position immediately on first render.

    if (previousProgress.current === null) {

      updatePosition(safeProgress);

      return;
    }


    // Respect reduced-motion settings.

    if (
      window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches
    ) {

      updatePosition(safeProgress);

      return;
    }


    const initial = previousProgress.current;

    const startedAt = performance.now();

    const duration = 1000;


    function animate(now) {

      const fraction = Math.max(
        0,
        Math.min(
          (now - startedAt) / duration,
          1
        )
      );

      const eased =
        1 - Math.pow(1 - fraction, 3);

      const current =
        initial +
        (safeProgress - initial) * eased;

      updatePosition(current);

      if (fraction < 1) {

        animationFrame =
          requestAnimationFrame(animate);
      }
    }


    animationFrame =
      requestAnimationFrame(animate);


    return () => {

      cancelAnimationFrame(animationFrame);

    };

  }, [safeProgress]);


  // ========================================
  // SCENIC SVG MAP
  // ========================================

  return (

    <svg
      viewBox="0 0 800 340"
      className="journey-adventure-map"
      role="img"
      aria-label={
        `Learning trail: ${safeProgress}% ` +
        `towards the next level`
      }
    >

      {/* BACKGROUND */}

      <rect
        width="800"
        height="340"
        rx="24"
        fill="#dcebd5"
      />


      {/* SUN */}

      <circle
        cx="680"
        cy="50"
        r="30"
        fill="#f8d992"
      />


      {/* CLOUDS */}

      <g fill="#ffffff" opacity="0.65">

        <ellipse
          cx="120"
          cy="45"
          rx="42"
          ry="13"
        />

        <ellipse
          cx="104"
          cy="37"
          rx="20"
          ry="15"
        />

        <ellipse
          cx="138"
          cy="34"
          rx="22"
          ry="18"
        />

        <ellipse
          cx="480"
          cy="48"
          rx="45"
          ry="14"
        />

      </g>


      {/* MOUNTAINS */}

      <path
        d="M0 140 L130 25 L250 145 L390 35
           L560 160 L680 85 L800 160 V340 H0Z"
        fill="#b8d5c0"
      />

      <path
        d="M0 200 Q150 100 300 200
           T800 180 V340 H0Z"
        fill="#c8dfbb"
      />


      {/* LAKE */}

      <ellipse
        cx="570"
        cy="245"
        rx="130"
        ry="47"
        fill="#b1d9df"
      />

      <ellipse
        cx="570"
        cy="245"
        rx="100"
        ry="32"
        fill="#a2cdd8"
      />


      {/* WATER RIPPLES */}

      <path
        d="M500 240 Q535 232 570 240
           M550 260 Q585 252 620 260"
        fill="none"
        stroke="#d9edf0"
        strokeWidth="3"
        strokeLinecap="round"
      />


      {/* TREES */}

      {[
        [40, 100],
        [130, 100],
        [220, 70],
        [320, 260],
        [420, 230],
        [490, 35],
        [650, 275],
        [735, 230],
        [590, 50]

      ].map(([x, y], index) => (

        <g
          key={index}
          transform={`translate(${x}, ${y})`}
        >

          <rect
            x="-4"
            y="10"
            width="8"
            height="17"
            rx="2"
            fill="#a78d72"
          />

          <path
            d="M-20 15 L0 -25 L20 15Z"
            fill="#79a98a"
          />

          <path
            d="M-15 0 L0 -35 L15 0Z"
            fill="#91bb96"
          />

        </g>

      ))}


      {/* FLOWERS */}

      {[
        [85, 300],
        [190, 240],
        [365, 300],
        [680, 200],
        [700, 300]

      ].map(([x, y], index) => (

        <g key={index}>

          <circle
            cx={x}
            cy={y}
            r="5"
            fill="#e8b4cc"
          />

          <circle
            cx={x + 5}
            cy={y - 4}
            r="4"
            fill="#f5d9a0"
          />

          <circle
            cx={x - 5}
            cy={y - 3}
            r="4"
            fill="#c5b0e4"
          />

        </g>

      ))}


      {/* ROAD BORDER */}

      <path
        d={ROAD_PATH}
        stroke="#b6c9a6"
        strokeWidth="48"
        fill="none"
        strokeLinecap="round"
      />


      {/* MAIN ROAD */}

      <path
        ref={roadRef}
        d={ROAD_PATH}
        stroke="#879992"
        strokeWidth="36"
        fill="none"
        strokeLinecap="round"
      />


      {/* ROAD CENTRE MARKINGS */}

      <path
        d={ROAD_PATH}
        stroke="#fff5d9"
        strokeWidth="3"
        strokeDasharray="12 12"
        fill="none"
      />


      {/* XP PROGRESS LINE */}

      <path
        d={ROAD_PATH}
        pathLength="100"
        stroke="#b9a2e6"
        strokeWidth="7"
        strokeDasharray={`${safeProgress} 100`}
        strokeLinecap="round"
        fill="none"
        opacity={safeProgress > 0 ? 1 : 0}
      />


      {/* STARTING POINT */}

      <circle
        cx="55"
        cy="260"
        r="13"
        fill="#f5edff"
        stroke="#9276ce"
        strokeWidth="3"
      />

      <text
        x="55"
        y="310"
        fontSize="12"
        textAnchor="middle"
        fill="#526d59"
        fontWeight="bold"
      >
        Start
      </text>


      {/* NEXT LEVEL FLAG */}

      <path
        d="M750 45 V8 L785 20 L750 30"
        fill="#94c29f"
        stroke="#548267"
        strokeWidth="3"
      />

      <text
        x="740"
        y="84"
        fontSize="12"
        fontWeight="bold"
        textAnchor="middle"
        fill="#526d59"
      >
        Next Level
      </text>


      {/* ==================================
          MOVING CAR
          Uses actual SVG road coordinates.
          Rendered last to remain visible.
      ================================== */}

      <g
        transform={
          `translate(${carPosition.x}, ${carPosition.y}) ` +
          `rotate(${carPosition.angle})`
        }
        pointerEvents="none"
      >

        <g transform="scale(0.65)">

          {/* CAR SHADOW */}

          <ellipse
            cx="0"
            cy="12"
            rx="26"
            ry="6"
            fill="#50605b"
            opacity="0.2"
          />


          {/* CAR BODY */}

          <rect
            x="-24"
            y="-10"
            width="48"
            height="22"
            rx="7"
            fill="#9273cd"
            stroke="#67509c"
            strokeWidth="1.5"
          />


          {/* CAR ROOF */}

          <path
            d="M-17 -10 L-9 -25 H12 L20 -10Z"
            fill="#c4b1ec"
          />


          {/* WINDSCREEN */}

          <path
            d="M-7 -21 H10 L15 -12 H-12Z"
            fill="#f5edff"
          />


          {/* HEADLIGHT */}

          <rect
            x="18"
            y="-3"
            width="6"
            height="6"
            rx="2"
            fill="#fff1ba"
          />


          {/* REAR LIGHT */}

          <rect
            x="-24"
            y="-3"
            width="5"
            height="6"
            rx="2"
            fill="#e8a5b7"
          />


          {/* WHEELS */}

          <circle
            cx="-13"
            cy="13"
            r="7"
            fill="#4b4654"
          />

          <circle
            cx="13"
            cy="13"
            r="7"
            fill="#4b4654"
          />


          {/* WHEEL CENTRES */}

          <circle
            cx="-13"
            cy="13"
            r="3"
            fill="#b4a6c7"
          />

          <circle
            cx="13"
            cy="13"
            r="3"
            fill="#b4a6c7"
          />

        </g>

      </g>

    </svg>

  );
}


// ==========================================
// MAIN STUDY JOURNEY COMPONENT
// ==========================================

export default function StudyJourney({ game }) {

  if (!game) {

    return (

      <section className="student-card">

        <div className="journey-loading">

          <Compass size={35} />

          <h3>Loading your study journey...</h3>

          <p className="muted">
            Retrieving your learning achievements.
          </p>

        </div>

      </section>

    );
  }


  // ========================================
  // REAL BACKEND STATISTICS
  // ========================================

  const level = game.level || 1;

  const totalXp = game.total_xp || 0;

  const progress = Math.min(
    100,
    Math.max(0, Number(game.level_progress) || 0)
  );

  const remainingXp =
    game.xp_to_next_level ?? 100;

  const completedTasks =
    game.completed_tasks || 0;

  const focusSessions =
    game.total_sessions || 0;

  const studyDays =
    game.study_days || 0;

  const badges =
    Array.isArray(game.badges)
      ? game.badges
      : [];

  const unlockedCount =
    badges.filter(
      badge => badge.unlocked
    ).length;


  // ========================================
  // METRIC CARDS
  // ========================================

  const metrics = [

    {
      label: "Tasks completed",
      value: completedTasks,
      icon: CheckCircle2,
      color: "mint"
    },

    {
      label: "Focus sessions",
      value: focusSessions,
      icon: Timer,
      color: "lavender"
    },

    {
      label: "Study days",
      value: studyDays,
      icon: CalendarDays,
      color: "peach"
    },

    {
      label: "Achievements",
      value: `${unlockedCount}/${badges.length}`,
      icon: Trophy,
      color: "rose"
    }

  ];


  // ========================================
  // PERSONAL MILESTONES
  // ========================================

  const milestones = [

    {
      title: "First study task",
      description: "Complete your first task",
      current: completedTasks,
      target: 1,
      icon: Sprout
    },

    {
      title: "Five little goals",
      description: "Complete five study tasks",
      current: completedTasks,
      target: 5,
      icon: Star
    },

    {
      title: "Focused learner",
      description: "Complete five focus sessions",
      current: focusSessions,
      target: 5,
      icon: BookOpen
    },

    {
      title: "Growing knowledge",
      description: "Study on three different days",
      current: studyDays,
      target: 3,
      icon: Flower2
    }

  ];


  // ========================================
  // USER INTERFACE
  // ========================================

  return (

    <section className="study-journey">


      {/* HEADER */}

      <header className="journey-heading">

        <div>

          <span className="journey-eyebrow">
            YOUR PERSONAL LEARNING ADVENTURE
          </span>

          <h2>The Learning Trail</h2>

          <p>
            Every little achievement is a step forward.
          </p>

        </div>

        <Compass size={40} />

      </header>


      {/* LEVEL AND XP */}

      <article className="journey-level-card">

        <div className="journey-level-header">

          <div>

            <span>CURRENT LEVEL</span>

            <h2>Level {level}</h2>

            <p>{getLevelTitle(level)}</p>

          </div>

          <div className="journey-level-icon">

            <Award size={60} />

          </div>

        </div>


        <div className="journey-xp-details">

          <strong>{totalXp} XP earned</strong>

          <span>
            {remainingXp} XP to next level
          </span>

        </div>


        <div
          className="journey-xp-track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          aria-label="Progress to next level"
        >

          <div
            style={{
              width: `${progress}%`
            }}
          />

        </div>


        <p className="journey-level-caption">

          {progress}/100 XP towards Level {level + 1}

        </p>

      </article>


      {/* METRIC CARDS */}

      <div className="journey-metrics">

        {metrics.map(metric => {

          const Icon = metric.icon;

          return (

            <article
              key={metric.label}
              className={
                `journey-metric ${metric.color}`
              }
            >

              <Icon size={26} />

              <strong>{metric.value}</strong>

              <span>{metric.label}</span>

            </article>

          );

        })}

      </div>


      {/* ADVENTURE MAP */}

      <article className="journey-panel">

        <div className="journey-panel-heading">

          <Map size={24} />

          <div>

            <h3>Your Adventure Map</h3>

            <p>
              Your little car travels further as
              you gain experience points.
            </p>

          </div>

        </div>


        <AdventureMap progress={progress} />


        <div className="journey-map-footer">

          <span>

            <Flag size={17} />

            Level {level}

          </span>

          <strong>{progress}% completed</strong>

          <span>

            Level {level + 1}

            <Trophy size={18} />

          </span>

        </div>

      </article>


      {/* ACHIEVEMENT COLLECTION */}

      <article className="journey-panel">

        <div className="journey-panel-heading">

          <Trophy size={25} />

          <div>

            <h3>Your Achievement Collection</h3>

            <p>
              {unlockedCount} of {badges.length}
              {" "}achievements unlocked.
            </p>

          </div>

        </div>


        <div className="journey-badge-grid">

          {badges.map(badge => {

            const Icon =
              badgeIcons[badge.id] || Star;

            return (

              <article
                key={badge.id}
                className={
                  `journey-badge ${
                    badge.unlocked
                      ? "earned"
                      : "locked"
                  }`
                }
              >

                <div className="journey-badge-icon">

                  <Icon size={36} />

                </div>


                <h4>{badge.name}</h4>

                <p>{badge.description}</p>


                <span className="journey-badge-status">

                  {badge.unlocked ? (

                    <>
                      <CheckCircle2 size={14} />
                      Unlocked
                    </>

                  ) : (

                    <>
                      <Lock size={14} />
                      Not yet unlocked
                    </>

                  )}

                </span>

              </article>

            );

          })}

        </div>

      </article>


      {/* PERSONAL MILESTONES */}

      <article className="journey-panel">

        <div className="journey-panel-heading">

          <Flag size={25} />

          <div>

            <h3>Personal Milestones</h3>

            <p>
              Celebrate progress at your own pace.
            </p>

          </div>

        </div>


        <div className="journey-milestones">

          {milestones.map(milestone => {

            const Icon = milestone.icon;

            const completed =
              milestone.current >= milestone.target;

            const value = Math.min(
              milestone.current,
              milestone.target
            );

            const percent =
              value / milestone.target * 100;

            return (

              <div
                className="journey-milestone"
                key={milestone.title}
              >

                <div className="journey-milestone-icon">

                  <Icon size={24} />

                </div>


                <div className="journey-milestone-content">

                  <h4>{milestone.title}</h4>

                  <p>{milestone.description}</p>


                  <div className="milestone-progress-track">

                    <div
                      style={{
                        width: `${percent}%`
                      }}
                    />

                  </div>


                  <span>
                    {value}/{milestone.target} completed
                  </span>

                </div>


                {completed && (

                  <CheckCircle2
                    size={24}
                    color="#527661"
                  />

                )}

              </div>

            );

          })}

        </div>

      </article>


      {/* XP RULES */}

      <article className="journey-panel">

        <div className="journey-panel-heading">

          <Sparkles size={25} />

          <div>

            <h3>How Experience Points Work</h3>

            <p>
              Your learning activities contribute to XP.
            </p>

          </div>

        </div>


        <div className="journey-xp-rules">

          <div>

            <CheckCircle2 size={24} />

            <span>Complete a task</span>

            <strong>10 XP</strong>

          </div>


          <div>

            <CalendarDays size={24} />

            <span>
              Complete a focus session on a new study day
            </span>

            <strong>20 XP</strong>

          </div>


          <div>

            <Award size={24} />

            <span>Advance to the next level</span>

            <strong>100 XP</strong>

          </div>

        </div>

      </article>


      {/* SUPPORTIVE MESSAGE */}

      <article className="journey-encouragement">

        <Heart size={30} />

        <div>

          <h3>
            Enjoy the journey, not just the destination.
          </h3>

          <p>
            Experience points and badges celebrate
            your recorded activities. They do not
            determine your intelligence or ability.
            Rest and learning at your own pace matter too.
          </p>

        </div>

      </article>

    </section>

  );
}
