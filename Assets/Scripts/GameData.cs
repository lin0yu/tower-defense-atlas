using UnityEngine;

public enum TowerType { Arrow, Cannon, Crystal, Ice, Lightning, Poison }

public class TowerInfo
{
    public TowerType type;
    public string name;
    public int row;              // 在 10_T1_攻击炮台 图集里的行
    public int cost;
    public float damage;
    public float range;
    public float fireInterval;   // 射击间隔（秒）
    public float projectileSpeed;
    public float splashRadius;
    public float slowFactor;     // >0 表示减速
    public float slowDuration;
    public float poisonDps;      // >0 表示中毒
    public float poisonDuration;
    public Color color;
    public int upgradeCost;
}

public class LevelDef
{
    public string name;
    public string bgArt;
    public Vector2[] pathNorm;   // 归一化坐标 [0,1]，y 从下往上
    public int startGold;
    public int startLives;
}

public static class GameData
{
    public const float WORLD_HEIGHT = 10f;

    public const string TOWER_ATLAS = "10_T1_攻击炮台";
    public const int TOWER_ATLAS_ROWS = 8;
    public const int TOWER_ATLAS_COLS = 3;

    public const string NORMAL_ATLAS = "05_B1_普通小怪";
    public const string ELITE_ATLAS = "06_B2_精英与飞行怪";
    public const string BOSS_ATLAS = "07_C1_Boss甲乙";
    public const string BOSS2_ATLAS = "08_C2_Boss丙丁";

    public static readonly TowerInfo[] Towers =
    {
        new TowerInfo { type = TowerType.Arrow,     name = "箭塔",   row = 0, cost = 50,  damage = 8f,  range = 3.0f, fireInterval = 0.7f, projectileSpeed = 20f, splashRadius = 0f,   color = new Color(1f, 0.85f, 0.3f),  upgradeCost = 40 },
        new TowerInfo { type = TowerType.Cannon,    name = "弩炮",   row = 1, cost = 90,  damage = 34f, range = 3.2f, fireInterval = 1.6f, projectileSpeed = 10f, splashRadius = 1.3f, color = new Color(1f, 0.5f, 0.15f),   upgradeCost = 75 },
        new TowerInfo { type = TowerType.Crystal,   name = "水晶塔", row = 2, cost = 80,  damage = 20f, range = 3.6f, fireInterval = 1.0f, projectileSpeed = 14f, splashRadius = 0f,   color = new Color(0.8f, 0.4f, 1f),    upgradeCost = 65 },
        new TowerInfo { type = TowerType.Ice,       name = "冰霜塔", row = 3, cost = 70,  damage = 6f,  range = 3.2f, fireInterval = 0.8f, projectileSpeed = 22f, splashRadius = 0.8f, color = new Color(0.4f, 0.85f, 1f),   upgradeCost = 55, slowFactor = 0.55f, slowDuration = 1.6f },
        new TowerInfo { type = TowerType.Lightning, name = "电击塔", row = 4, cost = 100, damage = 14f, range = 3.0f, fireInterval = 0.35f,projectileSpeed = 32f, splashRadius = 0f,   color = new Color(0.7f, 0.5f, 1f),    upgradeCost = 80 },
        new TowerInfo { type = TowerType.Poison,    name = "毒液塔", row = 6, cost = 85,  damage = 5f,  range = 3.0f, fireInterval = 1.0f, projectileSpeed = 12f, splashRadius = 1.0f, color = new Color(0.5f, 0.9f, 0.35f), upgradeCost = 70, poisonDps = 6f, poisonDuration = 3f },
    };

    public static readonly LevelDef[] Levels =
    {
        new LevelDef
        {
            name = "第一章 · 初醒平原",
            bgArt = "45_M01_战役地图_草原",
            startGold = 160,
            startLives = 20,
            pathNorm = new Vector2[]
            {
                new Vector2(0.02f, 0.30f), new Vector2(0.20f, 0.30f), new Vector2(0.20f, 0.72f),
                new Vector2(0.40f, 0.72f), new Vector2(0.40f, 0.28f), new Vector2(0.60f, 0.28f),
                new Vector2(0.60f, 0.68f), new Vector2(0.80f, 0.68f), new Vector2(0.80f, 0.40f),
                new Vector2(0.98f, 0.40f),
            }
        },
        new LevelDef
        {
            name = "第二章 · 苍风峡谷",
            bgArt = "46_M02_战役地图_峡谷",
            startGold = 180,
            startLives = 20,
            pathNorm = new Vector2[]
            {
                new Vector2(0.02f, 0.50f), new Vector2(0.18f, 0.50f), new Vector2(0.18f, 0.20f),
                new Vector2(0.35f, 0.20f), new Vector2(0.35f, 0.80f), new Vector2(0.52f, 0.80f),
                new Vector2(0.52f, 0.35f), new Vector2(0.68f, 0.35f), new Vector2(0.68f, 0.75f),
                new Vector2(0.85f, 0.75f), new Vector2(0.85f, 0.50f), new Vector2(0.98f, 0.50f),
            }
        },
        new LevelDef
        {
            name = "第三章 · 熔岩之心",
            bgArt = "47_M03_战役地图_火山",
            startGold = 200,
            startLives = 20,
            pathNorm = new Vector2[]
            {
                new Vector2(0.02f, 0.20f), new Vector2(0.15f, 0.20f), new Vector2(0.15f, 0.60f),
                new Vector2(0.30f, 0.60f), new Vector2(0.30f, 0.35f), new Vector2(0.45f, 0.35f),
                new Vector2(0.45f, 0.80f), new Vector2(0.62f, 0.80f), new Vector2(0.62f, 0.45f),
                new Vector2(0.78f, 0.45f), new Vector2(0.78f, 0.70f), new Vector2(0.98f, 0.70f),
            }
        },
    };

    public const int MAX_WAVE = 12;
}
