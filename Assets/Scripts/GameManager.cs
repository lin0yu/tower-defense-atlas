using System;
using System.Collections.Generic;
using UnityEngine;

public enum GameState { Menu, Playing, BuffChoice, Win, Lose }

public enum EnemyKind { Normal, Elite, Flying, Boss }

public class SpawnEntry
{
    public EnemyKind kind;
    public int row;
    public float hpMul;
}

public class TowerSpot
{
    public Vector2 pos;
    public bool occupied;
    public Tower tower;
    public SpriteRenderer marker;
}

public class BuffDef
{
    public string name;
    public string desc;
    public int iconRow;
    public int iconCol;
    public Action apply;
}

public class GameManager : MonoBehaviour
{
    public static GameManager I;

    public GameState state = GameState.Menu;

    // --- 经济 / 进度 ---
    public int gold;
    public int lives;
    public int wave;
    public int score;
    int _levelIndex;
    string _levelName = "";

    // --- 肉鸽加成 ---
    public float damageMul = 1f;
    public float rateMul = 1f;
    public float rangeMul = 1f;
    public float goldMul = 1f;
    public float bossDamageMul = 1f;
    public float slowBonus = 1f;
    public float poisonMul = 1f;
    public float critChance = 0f;
    public float costMul = 1f;

    // --- 世界 ---
    Camera _cam;
    Transform _worldRoot;
    float _worldW = 16f;
    float _worldH = 10f;
    SpriteRenderer _bg;
    Vector2[] _worldPath = new Vector2[0];

    public List<Enemy> enemies = new List<Enemy>();
    public List<Tower> towers = new List<Tower>();
    public List<TowerSpot> spots = new List<TowerSpot>();

    int _selectedBuild = -1;
    Tower _selectedTower;

    // --- 波次 ---
    Queue<SpawnEntry> _spawnQueue = new Queue<SpawnEntry>();
    bool _spawning;
    float _spawnTimer;

    // --- UI ---
    float _scale = 1f;
    float _vw = 1920f;
    float _vh = 1080f;
    GUIStyle _label, _labelRight, _small, _centerLabel, _wrapLabel, _big, _sub, _bigBtnLabel, _btnLabel, _invis;
    bool _stylesReady;
    Font _uiFont;
    string _toast = "";
    float _toastT;

    List<BuffDef> _buffChoices = new List<BuffDef>();

    public bool IsCombatActive { get { return state == GameState.Playing; } }

    void Awake()
    {
        I = this;
        SetupCamera();
        ResetBuffs();
    }

    void SetupCamera()
    {
        _cam = Camera.main;
        if (_cam == null)
        {
            GameObject go = new GameObject("Main Camera");
            go.tag = "MainCamera";
            _cam = go.AddComponent<Camera>();
            go.AddComponent<AudioListener>();
        }
        _cam.orthographic = true;
        _cam.orthographicSize = GameData.WORLD_HEIGHT * 0.5f;
        _cam.transform.position = new Vector3(0f, 0f, -10f);
        _cam.clearFlags = CameraClearFlags.SolidColor;
        _cam.backgroundColor = new Color(0.04f, 0.05f, 0.09f);
    }

    void RefreshMetrics()
    {
        _scale = Screen.height / 1080f;
        if (_scale <= 0.0001f) _scale = 1f;
        _vh = 1080f;
        _vw = _vh * ((float)Screen.width / Mathf.Max(1, Screen.height));
    }

    void ResetBuffs()
    {
        damageMul = rateMul = rangeMul = goldMul = bossDamageMul = slowBonus = poisonMul = costMul = 1f;
        critChance = 0f;
    }

    // =====================================================================
    // 关卡
    // =====================================================================
    public void StartLevel(int idx)
    {
        _levelIndex = Mathf.Clamp(idx, 0, GameData.Levels.Length - 1);
        LevelDef lv = GameData.Levels[_levelIndex];
        _levelName = lv.name;

        ComputeWorld();

        if (_worldRoot != null) Destroy(_worldRoot.gameObject);
        _worldRoot = new GameObject("World").transform;

        enemies.Clear();
        towers.Clear();
        spots.Clear();
        _selectedBuild = -1;
        _selectedTower = null;

        gold = lv.startGold;
        lives = lv.startLives;
        wave = 0;
        score = 0;
        ResetBuffs();

        BuildBackground(lv.bgArt);
        BuildPath(lv);
        BuildSpots();

        state = GameState.Playing;
        StartWave(1);
    }

    void ComputeWorld()
    {
        float aspect = (float)Screen.width / Mathf.Max(1, Screen.height);
        _worldH = GameData.WORLD_HEIGHT;
        _worldW = _worldH * aspect;
        if (_cam != null) _cam.orthographicSize = _worldH * 0.5f;
    }

    Vector2 NormToWorld(Vector2 n)
    {
        return new Vector2((n.x - 0.5f) * _worldW, (n.y - 0.5f) * _worldH);
    }

    void BuildBackground(string art)
    {
        GameObject go = new GameObject("Background");
        go.transform.SetParent(_worldRoot, false);
        _bg = go.AddComponent<SpriteRenderer>();
        _bg.sprite = ArtLoader.Full(art);
        _bg.sortingOrder = -100;
        if (_bg.sprite != null)
        {
            Vector2 sz = _bg.sprite.bounds.size;
            go.transform.localScale = new Vector3((_worldW * 1.02f) / sz.x, (_worldH * 1.02f) / sz.y, 1f);
        }
        go.transform.position = Vector3.zero;
    }

    void BuildPath(LevelDef lv)
    {
        _worldPath = new Vector2[lv.pathNorm.Length];
        for (int i = 0; i < lv.pathNorm.Length; i++) _worldPath[i] = NormToWorld(lv.pathNorm[i]);

        GameObject go = new GameObject("Path");
        go.transform.SetParent(_worldRoot, false);
        LineRenderer lr = go.AddComponent<LineRenderer>();
        lr.useWorldSpace = true;
        lr.positionCount = _worldPath.Length;
        for (int i = 0; i < _worldPath.Length; i++)
            lr.SetPosition(i, new Vector3(_worldPath[i].x, _worldPath[i].y, 0f));
        lr.startWidth = 0.9f;
        lr.endWidth = 0.9f;
        lr.numCapVertices = 4;
        lr.numCornerVertices = 4;
        Shader sp = Shader.Find("Sprites/Default");
        if (sp != null) lr.material = new Material(sp);
        lr.startColor = new Color(0.18f, 0.12f, 0.06f, 0.5f);
        lr.endColor = new Color(0.18f, 0.12f, 0.06f, 0.5f);
        lr.sortingOrder = -50;
    }

    void BuildSpots()
    {
        int gx = 12, gy = 7;
        for (int ix = 1; ix < gx; ix++)
        {
            for (int iy = 1; iy < gy; iy++)
            {
                Vector2 w = NormToWorld(new Vector2((float)ix / gx, (float)iy / gy));
                if (DistToPath(w) < 1.05f) continue;

                bool near = false;
                for (int k = 0; k < spots.Count; k++)
                    if (Vector2.Distance(spots[k].pos, w) < 1.05f) { near = true; break; }
                if (near) continue;

                TowerSpot spot = new TowerSpot();
                spot.pos = w;
                CreateMarker(spot);
                spots.Add(spot);
            }
        }
    }

    void CreateMarker(TowerSpot s)
    {
        GameObject go = new GameObject("Spot");
        go.transform.SetParent(_worldRoot, false);
        go.transform.position = new Vector3(s.pos.x, s.pos.y, 0f);
        SpriteRenderer sr = go.AddComponent<SpriteRenderer>();
        sr.sprite = ArtLoader.SpriteFromTexture(ArtLoader.Ring());
        sr.sortingOrder = -10;
        float sc = 0.9f / 0.96f;
        go.transform.localScale = new Vector3(sc, sc, 1f);
        sr.color = new Color(0.4f, 0.9f, 1f, 0.2f);
        s.marker = sr;
    }

    float DistToPath(Vector2 p)
    {
        float best = float.MaxValue;
        for (int i = 0; i < _worldPath.Length - 1; i++)
        {
            float d = DistPointSegment(p, _worldPath[i], _worldPath[i + 1]);
            if (d < best) best = d;
        }
        return best;
    }

    static float DistPointSegment(Vector2 p, Vector2 a, Vector2 b)
    {
        Vector2 ab = b - a;
        float denom = Mathf.Max(0.0001f, Vector2.Dot(ab, ab));
        float t = Mathf.Clamp01(Vector2.Dot(p - a, ab) / denom);
        Vector2 proj = a + ab * t;
        return Vector2.Distance(p, proj);
    }

    // =====================================================================
    // 波次
    // =====================================================================
    void StartWave(int w)
    {
        wave = w;
        state = GameState.Playing;
        _spawnQueue.Clear();

        float hpMul = 1f + 0.16f * (w - 1);
        int normalCount;
        if (w >= GameData.MAX_WAVE)
        {
            normalCount = 10;
            Enqueue(EnemyKind.Elite, 4, hpMul);
            Enqueue(EnemyKind.Flying, 5, hpMul);
            Enqueue(EnemyKind.Boss, 1, hpMul);
        }
        else
        {
            normalCount = 6 + w * 2;
            if (w % 4 == 0) Enqueue(EnemyKind.Elite, 2 + w / 2, hpMul);
            if (w >= 8) Enqueue(EnemyKind.Flying, 3 + w / 2, hpMul);
        }
        Enqueue(EnemyKind.Normal, normalCount, hpMul);

        _spawning = true;
        _spawnTimer = 0.6f;
    }

    void Enqueue(EnemyKind kind, int count, float hpMul)
    {
        for (int i = 0; i < count; i++)
        {
            SpawnEntry e = new SpawnEntry();
            e.kind = kind;
            e.row = i;
            e.hpMul = hpMul;
            _spawnQueue.Enqueue(e);
        }
    }

    void SpawnNextEntry()
    {
        if (_spawnQueue.Count == 0) return;
        SpawnEntry se = _spawnQueue.Dequeue();
        Enemy e = CreateEnemy(se);
        if (e != null) enemies.Add(e);
    }

    Enemy CreateEnemy(SpawnEntry se)
    {
        Sprite[] frames = null;
        float hp, spd, reward, height;
        int dmg;
        bool boss = false;

        if (se.kind == EnemyKind.Normal)
        {
            frames = Row(ArtLoader.Atlas(GameData.NORMAL_ATLAS, 8, 4), se.row % 8);
            hp = 30f * se.hpMul; spd = 1.3f; reward = 8f; dmg = 1; height = 1.0f;
        }
        else if (se.kind == EnemyKind.Elite)
        {
            frames = Row(ArtLoader.Atlas(GameData.ELITE_ATLAS, 8, 4), se.row % 4);
            hp = 120f * se.hpMul; spd = 0.95f; reward = 22f; dmg = 2; height = 1.4f;
        }
        else if (se.kind == EnemyKind.Flying)
        {
            frames = Row(ArtLoader.Atlas(GameData.ELITE_ATLAS, 8, 4), 4 + (se.row % 4));
            hp = 70f * se.hpMul; spd = 1.7f; reward = 15f; dmg = 1; height = 1.1f;
        }
        else
        {
            frames = Row(ArtLoader.Atlas(GameData.BOSS_ATLAS, 8, 4), se.row % 4);
            hp = 1500f * se.hpMul; spd = 0.7f; reward = 250f; dmg = 8; height = 2.6f; boss = true;
        }

        return Enemy.Create(_worldRoot, _worldPath, frames, hp, spd, reward, dmg, boss, height);
    }

    static Sprite[] Row(Sprite[,] atlas, int r)
    {
        if (atlas == null) return null;
        r = Mathf.Clamp(r, 0, atlas.GetLength(0) - 1);
        int cols = atlas.GetLength(1);
        Sprite[] f = new Sprite[cols];
        for (int c = 0; c < cols; c++) f[c] = atlas[r, c];
        return f;
    }

    void OnWaveCleared()
    {
        if (wave >= GameData.MAX_WAVE) { Win(); return; }
        if (wave % 3 == 0) { EnterBuffChoice(); return; }
        StartWave(wave + 1);
    }

    void Win()
    {
        state = GameState.Win;
        score += 1000;
    }

    void Lose()
    {
        state = GameState.Lose;
    }

    // =====================================================================
    // 战斗结算
    // =====================================================================
    public Enemy FindTarget(Vector3 from, float range)
    {
        Enemy best = null;
        float bestProg = -1f;
        for (int i = 0; i < enemies.Count; i++)
        {
            Enemy e = enemies[i];
            if (e == null || e.Dead) continue;
            float d = Vector3.Distance(from, e.transform.position);
            if (d <= range && e.progress > bestProg)
            {
                best = e;
                bestProg = e.progress;
            }
        }
        return best;
    }

    public void HitEnemy(Enemy e, float dmg, TowerInfo info)
    {
        if (e == null || e.Dead) return;
        float final = dmg;
        if (critChance > 0f && UnityEngine.Random.value < critChance) final *= 2f;
        if (e.isBoss) final *= bossDamageMul;
        e.TakeDamage(final, info.color);
        if (info.slowFactor > 0f) e.ApplySlow(info.slowFactor, info.slowDuration * slowBonus);
        if (info.poisonDps > 0f) e.ApplyPoison(info.poisonDps * poisonMul, info.poisonDuration);
    }

    public void AreaDamage(Vector3 center, float radius, float dmg, TowerInfo info)
    {
        for (int i = enemies.Count - 1; i >= 0; i--)
        {
            Enemy e = enemies[i];
            if (e == null) { enemies.RemoveAt(i); continue; }
            if (e.Dead) continue;
            if (Vector3.Distance(center, e.transform.position) <= radius) HitEnemy(e, dmg, info);
        }
    }

    public void OnEnemyKilled(Enemy e)
    {
        if (e == null) return;
        if (_worldRoot == null || e.transform.parent != _worldRoot) { enemies.Remove(e); return; }
        int g = Mathf.RoundToInt(e.reward * goldMul);
        gold += g;
        score += Mathf.RoundToInt(e.reward);
        enemies.Remove(e);
        Effect.Create(e.transform.position, new Color(1f, 0.8f, 0.2f), e.isBoss ? 3f : 0.9f, 0.35f);
        if (e.isBoss) { score += 500; Toast("Boss 被击败！"); }
    }

    public void OnEnemyReachedEnd(Enemy e)
    {
        if (e == null) return;
        if (_worldRoot == null || e.transform.parent != _worldRoot) { enemies.Remove(e); return; }
        lives -= e.baseDamage;
        enemies.Remove(e);
        if (lives <= 0)
        {
            lives = 0;
            Lose();
        }
    }

    public void OnTowerSold(Tower t)
    {
        towers.Remove(t);
        for (int i = 0; i < spots.Count; i++)
        {
            if (spots[i].tower == t)
            {
                spots[i].tower = null;
                spots[i].occupied = false;
                if (spots[i].marker != null) spots[i].marker.gameObject.SetActive(true);
            }
        }
        if (_selectedTower == t) _selectedTower = null;
    }

    // =====================================================================
    // 建造 / 升级 / 出售
    // =====================================================================
    public int BuildCost(TowerInfo info)
    {
        return Mathf.RoundToInt(info.cost * costMul);
    }

    void TryBuild(TowerSpot spot, int tiIndex)
    {
        if (spot == null || spot.occupied) return;
        TowerInfo info = GameData.Towers[tiIndex];
        int cost = BuildCost(info);
        if (gold < cost) { Toast("金币不足"); return; }

        gold -= cost;
        Tower t = Tower.Create(_worldRoot, new Vector3(spot.pos.x, spot.pos.y, 0f), info);
        spot.tower = t;
        spot.occupied = true;
        if (spot.marker != null) spot.marker.gameObject.SetActive(false);
        towers.Add(t);
        Effect.Create(new Vector3(spot.pos.x, spot.pos.y, 0f), info.color, 1.5f, 0.3f);
        SelectTower(t);
        _selectedBuild = -1;
    }

    void SelectTower(Tower t)
    {
        if (_selectedTower == t) return;
        if (_selectedTower != null) _selectedTower.SetSelected(false);
        _selectedTower = t;
        if (_selectedTower != null) _selectedTower.SetSelected(true);
    }

    TowerSpot NearestFreeSpot(Vector3 p, float maxDist)
    {
        TowerSpot best = null;
        float bestD = maxDist;
        for (int i = 0; i < spots.Count; i++)
        {
            if (spots[i].occupied) continue;
            float d = Vector3.Distance(p, new Vector3(spots[i].pos.x, spots[i].pos.y, 0f));
            if (d < bestD) { bestD = d; best = spots[i]; }
        }
        return best;
    }

    Tower NearestTower(Vector3 p, float maxDist)
    {
        Tower best = null;
        float bestD = maxDist;
        for (int i = 0; i < towers.Count; i++)
        {
            float d = Vector3.Distance(p, towers[i].transform.position);
            if (d < bestD) { bestD = d; best = towers[i]; }
        }
        return best;
    }

    // =====================================================================
    // 主循环
    // =====================================================================
    void Update()
    {
        RefreshMetrics();

        if (state == GameState.Playing)
        {
            UpdateCombat();
            HandleInput();
            UpdateMarkers();
        }
        else if (state == GameState.BuffChoice)
        {
            UpdateMarkers();
        }

        if (_toastT > 0f) _toastT -= Time.deltaTime;
    }

    void UpdateCombat()
    {
        float dt = Time.deltaTime;

        if (_spawning)
        {
            _spawnTimer -= dt;
            if (_spawnTimer <= 0f)
            {
                if (_spawnQueue.Count > 0) SpawnNextEntry();
                _spawnTimer = 0.55f;
            }
            if (_spawnQueue.Count == 0) _spawning = false;
        }

        if (!_spawning && enemies.Count == 0) OnWaveCleared();
    }

    void HandleInput()
    {
        Vector2 guiMouse = new Vector2(Input.mousePosition.x / _scale,
            (Screen.height - Input.mousePosition.y) / _scale);

        if (Input.GetMouseButtonDown(1))
        {
            _selectedBuild = -1;
            SelectTower(null);
        }

        if (!Input.GetMouseButtonDown(0)) return;
        if (IsOverUI(guiMouse)) return;

        Vector3 wp = _cam.ScreenToWorldPoint(new Vector3(Input.mousePosition.x, Input.mousePosition.y, -_cam.transform.position.z));
        wp.z = 0f;

        if (_selectedBuild >= 0)
        {
            TowerSpot spot = NearestFreeSpot(wp, 0.9f);
            if (spot != null) TryBuild(spot, _selectedBuild);
        }
        else
        {
            Tower t = NearestTower(wp, 0.9f);
            SelectTower(t);
        }
    }

    bool IsOverUI(Vector2 p)
    {
        if (p.y <= 56f) return true;                    // 顶部 HUD
        if (p.y >= _vh - 148f) return true;             // 底部商店
        if (_selectedTower != null && p.x >= _vw - 330f && p.y <= 300f) return true; // 已选塔面板
        return false;
    }

    void UpdateMarkers()
    {
        for (int i = 0; i < spots.Count; i++)
        {
            TowerSpot s = spots[i];
            if (s.occupied || s.marker == null) continue;
            Color c;
            if (_selectedBuild >= 0)
            {
                c = new Color(0.35f, 1f, 0.45f, 0.38f);
                if (s == NearestFreeSpot(WorldFromGui(Input.mousePosition), 0.9f))
                    c = new Color(0.5f, 1f, 0.6f, 0.85f);
            }
            else
            {
                c = new Color(0.4f, 0.9f, 1f, 0.2f);
            }
            s.marker.color = c;
        }
    }

    Vector3 WorldFromGui(Vector3 screenPx)
    {
        Vector3 wp = _cam.ScreenToWorldPoint(new Vector3(screenPx.x, screenPx.y, -_cam.transform.position.z));
        wp.z = 0f;
        return wp;
    }

    void Toast(string msg)
    {
        _toast = msg;
        _toastT = 1.2f;
    }

    // =====================================================================
    // 肉鸽增益
    // =====================================================================
    void EnterBuffChoice()
    {
        state = GameState.BuffChoice;
        RollBuffs();
    }

    void RollBuffs()
    {
        List<BuffDef> pool = new List<BuffDef>();
        pool.Add(MakeBuff("锋利符文", "所有防御塔攻击力 +25%", 0, 0, delegate { damageMul *= 1.25f; }));
        pool.Add(MakeBuff("疾速齿轮", "所有防御塔攻击速度 +20%", 0, 1, delegate { rateMul *= 1.2f; }));
        pool.Add(MakeBuff("鹰眼", "所有防御塔射程 +15%", 0, 2, delegate { rangeMul *= 1.15f; }));
        pool.Add(MakeBuff("贪婪之手", "金币收益 +30%", 0, 3, delegate { goldMul *= 1.3f; }));
        pool.Add(MakeBuff("幸运星", "暴击率 +10%（暴击造成双倍伤害）", 1, 0, delegate { critChance = Mathf.Min(0.9f, critChance + 0.1f); }));
        pool.Add(MakeBuff("屠龙者", "对 Boss 伤害 +60%", 1, 1, delegate { bossDamageMul *= 1.6f; }));
        pool.Add(MakeBuff("坚壁", "立即恢复 3 点生命", 1, 2, delegate { lives += 3; }));
        pool.Add(MakeBuff("精打细算", "建造费用 -10%", 1, 3, delegate { costMul = Mathf.Max(0.4f, costMul * 0.9f); }));
        pool.Add(MakeBuff("火力全开", "攻击力 +15%，攻速 +10%", 2, 0, delegate { damageMul *= 1.15f; rateMul *= 1.1f; }));
        pool.Add(MakeBuff("寒冰之心", "减速持续时间 +50%", 2, 1, delegate { slowBonus *= 1.5f; }));
        pool.Add(MakeBuff("剧毒强化", "中毒伤害 +50%", 2, 2, delegate { poisonMul *= 1.5f; }));
        pool.Add(MakeBuff("天降横财", "立即获得 120 金币", 2, 3, delegate { gold += 120; }));

        _buffChoices.Clear();
        for (int i = 0; i < 3 && pool.Count > 0; i++)
        {
            int idx = UnityEngine.Random.Range(0, pool.Count);
            _buffChoices.Add(pool[idx]);
            pool.RemoveAt(idx);
        }
    }

    BuffDef MakeBuff(string name, string desc, int r, int c, Action apply)
    {
        BuffDef b = new BuffDef();
        b.name = name;
        b.desc = desc;
        b.iconRow = r;
        b.iconCol = c;
        b.apply = apply;
        return b;
    }

    void OnBuffPicked(BuffDef b)
    {
        if (b.apply != null) b.apply();
        Effect.Create(Vector3.zero, Color.white, 2f, 0.3f);
        Toast("获得祝福：" + b.name);
        StartWave(wave + 1);
    }

    void ReturnToMenu()
    {
        if (_worldRoot != null) Destroy(_worldRoot.gameObject);
        _worldRoot = null;
        enemies.Clear();
        towers.Clear();
        spots.Clear();
        state = GameState.Menu;
    }

    // =====================================================================
    // IMGUI
    // =====================================================================
    void InitStyles()
    {
        if (_stylesReady) return;
        _stylesReady = true;

        _label = new GUIStyle(GUI.skin.label);
        _label.fontSize = 22; _label.alignment = TextAnchor.MiddleLeft;
        _label.normal.textColor = Color.white;

        _labelRight = new GUIStyle(_label);
        _labelRight.alignment = TextAnchor.MiddleRight;
        _labelRight.fontSize = 20;

        _small = new GUIStyle(GUI.skin.label);
        _small.fontSize = 18; _small.alignment = TextAnchor.MiddleCenter;
        _small.normal.textColor = new Color(0.9f, 0.9f, 0.95f);

        _centerLabel = new GUIStyle(GUI.skin.label);
        _centerLabel.fontSize = 26; _centerLabel.fontStyle = FontStyle.Bold;
        _centerLabel.alignment = TextAnchor.MiddleCenter;
        _centerLabel.normal.textColor = Color.white;

        _wrapLabel = new GUIStyle(GUI.skin.label);
        _wrapLabel.fontSize = 20; _wrapLabel.wordWrap = true;
        _wrapLabel.alignment = TextAnchor.UpperCenter;
        _wrapLabel.normal.textColor = new Color(0.82f, 0.85f, 0.95f);

        _big = new GUIStyle(GUI.skin.label);
        _big.fontSize = 52; _big.fontStyle = FontStyle.Bold;
        _big.alignment = TextAnchor.MiddleCenter;
        _big.normal.textColor = Color.white;

        _sub = new GUIStyle(GUI.skin.label);
        _sub.fontSize = 24; _sub.alignment = TextAnchor.MiddleCenter;
        _sub.normal.textColor = new Color(0.85f, 0.8f, 0.6f);

        _bigBtnLabel = new GUIStyle(GUI.skin.label);
        _bigBtnLabel.fontSize = 36; _bigBtnLabel.fontStyle = FontStyle.Bold;
        _bigBtnLabel.alignment = TextAnchor.MiddleCenter;
        _bigBtnLabel.normal.textColor = Color.white;

        _btnLabel = new GUIStyle(GUI.skin.label);
        _btnLabel.fontSize = 22; _btnLabel.fontStyle = FontStyle.Bold;
        _btnLabel.alignment = TextAnchor.MiddleCenter;
        _btnLabel.normal.textColor = Color.white;

        _invis = new GUIStyle();

        Font f = GetUiFont();
        _label.font = f; _labelRight.font = f; _small.font = f; _centerLabel.font = f;
        _wrapLabel.font = f; _big.font = f; _sub.font = f; _bigBtnLabel.font = f; _btnLabel.font = f;
    }

    Font GetUiFont()
    {
        if (_uiFont != null) return _uiFont;
        string[] names = { "PingFang SC", "Hiragino Sans GB", "Heiti SC", "Microsoft YaHei", "SimHei", "Noto Sans CJK SC", "Source Han Sans SC", "Arial Unicode MS" };
        _uiFont = Font.CreateDynamicFontFromOSFont(names, 24);
        if (_uiFont == null) _uiFont = GUI.skin.font;
        return _uiFont;
    }

    void OnGUI()
    {
        RefreshMetrics();
        InitStyles();
        GUI.matrix = Matrix4x4.TRS(Vector3.zero, Quaternion.identity, new Vector3(_scale, _scale, 1f));

        if (state == GameState.Menu)
        {
            DrawMenu();
            return;
        }

        DrawHUD();
        DrawHealthBars();

        if (state == GameState.Playing || state == GameState.BuffChoice)
        {
            DrawShop();
            DrawSelectedPanel();
        }

        if (_toastT > 0f)
        {
            Rect tr = new Rect(_vw / 2f - 220f, 72f, 440f, 44f);
            Fill(tr, new Color(0f, 0f, 0f, 0.7f));
            GUI.Label(tr, _toast, _centerLabel);
        }

        if (state == GameState.BuffChoice) DrawBuffOverlay();
        else if (state == GameState.Win) DrawResult(true);
        else if (state == GameState.Lose) DrawResult(false);
    }

    void DrawMenu()
    {
        Texture2D bg = ArtLoader.Tex("62_UI1_Main_Menu");
        if (bg != null) GUI.DrawTexture(new Rect(0f, 0f, _vw, _vh), bg, ScaleMode.ScaleAndCrop);
        else Fill(new Rect(0f, 0f, _vw, _vh), new Color(0.05f, 0.07f, 0.12f, 1f));

        Fill(new Rect(0f, _vh - 320f, _vw, 320f), new Color(0f, 0f, 0f, 0.45f));

        GUI.Label(new Rect(0f, _vh * 0.30f, _vw, 100f), "灵脉大陆 · 塔防传说", _big);
        GUI.Label(new Rect(0f, _vh * 0.30f + 104f, _vw, 40f), "LEYLINE  TOWER  DEFENSE", _sub);

        Rect btn = new Rect(_vw / 2f - 170f, _vh * 0.62f, 340f, 90f);
        if (ColorButton(btn, "开 始 游 戏", new Color(0.82f, 0.55f, 0.16f, 0.95f), 40, true))
            StartLevel(0);

        GUI.Label(new Rect(0f, _vh - 60f, _vw, 30f),
            "肉鸽塔防 · 12 波 · " + GameData.Levels.Length + " 章节", _small);
    }

    void DrawHUD()
    {
        Fill(new Rect(0f, 0f, _vw, 56f), new Color(0.05f, 0.06f, 0.10f, 0.85f));
        GUI.Label(new Rect(24f, 8f, 240f, 40f), "金币  " + gold, _label);
        GUI.Label(new Rect(280f, 8f, 200f, 40f), "生命  " + lives, _label);
        GUI.Label(new Rect(500f, 8f, 280f, 40f), "波次  " + wave + " / " + GameData.MAX_WAVE, _label);
        GUI.Label(new Rect(760f, 8f, 240f, 40f), "分数  " + score, _label);
        GUI.Label(new Rect(_vw - 380f, 8f, 356f, 40f), _levelName, _labelRight);
    }

    void DrawShop()
    {
        float h = 148f;
        float y = _vh - h;
        Fill(new Rect(0f, y, _vw, h), new Color(0.05f, 0.06f, 0.10f, 0.9f));

        int n = GameData.Towers.Length;
        float bw = 150f, gap = 10f;
        float total = n * bw + (n - 1) * gap;
        float x = (_vw - total) * 0.5f;

        for (int i = 0; i < n; i++)
        {
            TowerInfo ti = GameData.Towers[i];
            Rect r = new Rect(x, y + 12f, bw, h - 24f);
            int cost = BuildCost(ti);
            bool afford = gold >= cost;
            bool sel = _selectedBuild == i;

            Color col = sel ? new Color(0.85f, 0.6f, 0.18f, 0.95f)
                            : new Color(0.14f, 0.19f, 0.28f, 0.95f);
            if (!afford && !sel) col = new Color(0.12f, 0.13f, 0.16f, 0.9f);

            bool hover = r.Contains(Event.current.mousePosition);
            if (hover && afford) col = Color.Lerp(col, Color.white, 0.12f);
            Fill(r, col);

            DrawAtlas(new Rect(r.x + 10f, r.y + 6f, bw - 20f, 66f),
                GameData.TOWER_ATLAS, GameData.TOWER_ATLAS_ROWS, GameData.TOWER_ATLAS_COLS, ti.row, 0);

            GUI.Label(new Rect(r.x, r.y + 74f, bw, 26f), ti.name, _small);
            GUI.Label(new Rect(r.x, r.y + 100f, bw, 26f),
                afford ? (cost + " 金") : ("<color=#ff6666>" + cost + " 金</color>"), _small);

            if (GUI.Button(r, GUIContent.none, _invis))
            {
                if (afford) _selectedBuild = (_selectedBuild == i ? -1 : i);
                else Toast("金币不足");
            }

            x += bw + gap;
        }
    }

    void DrawSelectedPanel()
    {
        if (_selectedTower == null) return;
        Tower t = _selectedTower;
        Rect r = new Rect(_vw - 330f, 70f, 320f, 230f);
        Fill(r, new Color(0.05f, 0.06f, 0.10f, 0.92f));

        GUI.Label(new Rect(r.x + 16f, r.y + 10f, 290f, 30f),
            t.info.name + "   Lv." + t.level, _label);

        GUI.Label(new Rect(r.x + 16f, r.y + 44f, 290f, 26f),
            "攻击 " + t.EffectiveDamage().ToString("0") +
            "   射程 " + t.EffectiveRange().ToString("0.0"), _small);

        if (t.CanUpgrade)
        {
            int uc = t.UpgradeCost();
            bool afford = gold >= uc;
            if (ColorButton(new Rect(r.x + 16f, r.y + 92f, 288f, 52f),
                    "升级  ( " + uc + " 金 )", new Color(0.2f, 0.6f, 0.3f, 0.95f), 24, afford))
                t.TryUpgrade();
        }
        else
        {
            GUI.Label(new Rect(r.x + 16f, r.y + 100f, 288f, 40f), "已 满 级", _centerLabel);
        }

        if (ColorButton(new Rect(r.x + 16f, r.y + 154f, 288f, 52f),
                "出售  ( +" + t.SellRefund() + " 金 )", new Color(0.65f, 0.2f, 0.2f, 0.95f), 24, true))
        {
            t.Sell();
            _selectedTower = null;
        }
    }

    void DrawHealthBars()
    {
        for (int i = 0; i < enemies.Count; i++)
        {
            Enemy e = enemies[i];
            if (e == null || e.Dead) continue;
            Vector3 sp = _cam.WorldToScreenPoint(e.transform.position + Vector3.up * (e.height * 0.55f));
            if (sp.z < 0f) continue;
            float gx = sp.x / _scale;
            float gy = (Screen.height - sp.y) / _scale;
            if (gx < -60f || gx > _vw + 60f || gy < -60f || gy > _vh + 60f) continue;

            float w = e.isBoss ? 100f : 46f;
            float h = e.isBoss ? 11f : 6f;
            Rect bg = new Rect(gx - w * 0.5f, gy - h - 6f, w, h);
            Fill(bg, new Color(0f, 0f, 0f, 0.65f));
            float f = Mathf.Clamp01(e.hp / e.maxHp);
            Fill(new Rect(bg.x, bg.y, w * f, h),
                e.isBoss ? new Color(0.95f, 0.25f, 0.25f) : new Color(0.3f, 0.9f, 0.35f));
        }
    }

    void DrawBuffOverlay()
    {
        Fill(new Rect(0f, 0f, _vw, _vh), new Color(0f, 0f, 0f, 0.72f));
        GUI.Label(new Rect(0f, _vh * 0.16f, _vw, 60f), "灵脉祝福 · 三选一", _big);

        float cardW = 300f, cardH = 380f, gap = 40f;
        float total = 3f * cardW + 2f * gap;
        float x = (_vw - total) * 0.5f;
        float y = _vh * 0.32f;

        for (int i = 0; i < _buffChoices.Count; i++)
        {
            BuffDef b = _buffChoices[i];
            Rect r = new Rect(x, y, cardW, cardH);
            bool hover = r.Contains(Event.current.mousePosition);
            Color col = hover ? new Color(0.18f, 0.22f, 0.34f, 1f) : new Color(0.12f, 0.14f, 0.22f, 0.98f);
            Fill(r, col);

            Rect icon = new Rect(r.x + 45f, r.y + 30f, cardW - 90f, 150f);
            Fill(icon, new Color(0f, 0f, 0f, 0.35f));
            DrawAtlas(icon, "59_R1_Roguelike_Buff_Cards", 8, 4, b.iconRow, b.iconCol);

            GUI.Label(new Rect(r.x + 10f, r.y + 195f, cardW - 20f, 40f), b.name, _centerLabel);
            GUI.Label(new Rect(r.x + 24f, r.y + 240f, cardW - 48f, 110f), b.desc, _wrapLabel);

            if (GUI.Button(r, GUIContent.none, _invis)) { OnBuffPicked(b); return; }
            x += cardW + gap;
        }
    }

    void DrawResult(bool win)
    {
        Fill(new Rect(0f, 0f, _vw, _vh), new Color(0f, 0f, 0f, 0.66f));

        GUI.Label(new Rect(0f, _vh * 0.26f, _vw, 110f),
            win ? "胜  利 ！" : "失  败", _big);

        string info = win
            ? "本关分数  " + score + "　剩余生命  " + lives
            : "坚持到第 " + wave + " 波　分数  " + score;
        GUI.Label(new Rect(0f, _vh * 0.26f + 116f, _vw, 40f), info, _sub);

        bool lastLevel = _levelIndex + 1 >= GameData.Levels.Length;

        if (win)
        {
            if (!lastLevel)
            {
                if (ColorButton(new Rect(_vw / 2f - 340f, _vh * 0.56f, 320f, 84f),
                        "下 一 关", new Color(0.2f, 0.6f, 0.3f, 0.95f), 32, true))
                    StartLevel(_levelIndex + 1);
            }
            else
            {
                GUI.Label(new Rect(0f, _vh * 0.5f, _vw, 40f), "恭喜通关全部章节！", _sub);
            }

            if (ColorButton(new Rect(_vw / 2f + 20f, _vh * 0.56f, 320f, 84f),
                    "返回主菜单", new Color(0.3f, 0.35f, 0.5f, 0.95f), 30, true))
                ReturnToMenu();
        }
        else
        {
            if (ColorButton(new Rect(_vw / 2f - 340f, _vh * 0.56f, 320f, 84f),
                    "重  试", new Color(0.82f, 0.55f, 0.16f, 0.95f), 32, true))
                StartLevel(_levelIndex);

            if (ColorButton(new Rect(_vw / 2f + 20f, _vh * 0.56f, 320f, 84f),
                    "返回主菜单", new Color(0.3f, 0.35f, 0.5f, 0.95f), 30, true))
                ReturnToMenu();
        }
    }

    // =====================================================================
    // IMGUI 小工具
    // =====================================================================
    void Fill(Rect r, Color c)
    {
        Color old = GUI.color;
        GUI.color = c;
        GUI.DrawTexture(r, ArtLoader.WhiteSquare());
        GUI.color = old;
    }

    void DrawAtlas(Rect r, string atlasName, int rows, int cols, int row, int col)
    {
        Texture2D tex = ArtLoader.Tex(atlasName);
        if (tex == null) { Fill(r, new Color(0.5f, 0.5f, 0.5f, 0.25f)); return; }
        float w = 1f / cols;
        float h = 1f / rows;
        float x = col * w;
        float y = 1f - (row + 1) * h;
        GUI.DrawTextureWithTexCoords(r, tex, new Rect(x, y, w, h), true);
    }

    bool ColorButton(Rect r, string text, Color col, int fontSize, bool enabled)
    {
        bool hover = enabled && r.Contains(Event.current.mousePosition);
        Color c = col;
        if (!enabled) c = new Color(0.22f, 0.23f, 0.27f, 0.9f);
        else if (hover) c = Color.Lerp(col, Color.white, 0.18f);
        Fill(r, c);

        bool clicked = enabled && GUI.Button(r, GUIContent.none, _invis);

        GUIStyle s = new GUIStyle(_btnLabel);
        s.fontSize = fontSize;
        GUI.Label(r, text, s);
        return clicked;
    }
}
