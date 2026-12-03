using UnityEngine;

// ============ 敌人 ============
public class Enemy : MonoBehaviour
{
    public float hp;
    public float maxHp;
    public float speed;
    public float reward;
    public int baseDamage = 1;
    public bool isBoss;
    public float height = 1.0f;
    public float progress;

    Sprite[] _frames;
    int _seg;
    float _speedMul = 1f;
    float _slowTimer;
    float _dotDps;
    float _dotTimer;

    SpriteRenderer _sr;
    float _animT;
    int _frame;
    float _flashT;
    Color _flashColor = Color.white;
    float _scaleMag = 1f;
    int _facing = 1;

    public bool Dead { get; private set; }

    Vector3[] _path;

    public static Enemy Create(Transform parent, Vector2[] pathNormWorld, Sprite[] frames,
        float hp, float speed, float reward, int baseDamage, bool boss, float height)
    {
        GameObject go = new GameObject("Enemy");
        go.transform.SetParent(parent, false);
        Enemy e = go.AddComponent<Enemy>();
        e.Init(pathNormWorld, frames, hp, speed, reward, baseDamage, boss, height);
        return e;
    }

    void Init(Vector2[] path, Sprite[] frames, float hp, float speed, float reward, int baseDamage, bool boss, float height)
    {
        Vector3[] p = new Vector3[path.Length];
        for (int i = 0; i < path.Length; i++) p[i] = new Vector3(path[i].x, path[i].y, 0f);
        _path = p;
        _frames = frames;
        this.hp = maxHp = hp;
        this.speed = speed;
        this.reward = reward;
        this.baseDamage = baseDamage;
        this.height = height;
        isBoss = boss;

        _sr = gameObject.AddComponent<SpriteRenderer>();
        _sr.sortingOrder = 10;
        transform.position = _path[0];
        _seg = 0;
        SetFrame(0);
    }

    void SetFrame(int i)
    {
        if (_frames == null || _frames.Length == 0) return;
        _sr.sprite = _frames[i % _frames.Length];
        float sh = _sr.sprite.bounds.size.y;
        _scaleMag = sh > 0.0001f ? height / sh : 1f;
        transform.localScale = new Vector3(_scaleMag * _facing, _scaleMag, 1f);
    }

    void Update()
    {
        if (Dead) return;
        if (GameManager.I != null && !GameManager.I.IsCombatActive) return; // 结算/选buff时冻结
        float dt = Time.deltaTime;

        if (_slowTimer > 0f)
        {
            _slowTimer -= dt;
            if (_slowTimer <= 0f) _speedMul = 1f;
        }
        if (_dotDps > 0f)
        {
            _dotTimer -= dt;
            hp -= _dotDps * dt;
            if (_dotTimer <= 0f) _dotDps = 0f;
            if (hp <= 0f) { Die(); return; }
        }

        Move(dt);
        Animate(dt);

        if (_flashT > 0f)
        {
            _flashT -= dt;
            _sr.color = Color.Lerp(Color.white, _flashColor, Mathf.Clamp01(_flashT / 0.12f));
        }
    }

    void Move(float dt)
    {
        if (_path == null || _path.Length < 2) return;
        if (_seg >= _path.Length - 1) { ReachEnd(); return; }

        Vector3 cur = transform.position;
        Vector3 target = _path[_seg + 1];
        float step = speed * _speedMul * dt;
        float dist = Vector3.Distance(cur, target);

        if (step >= dist)
        {
            transform.position = target;
            _seg++;
            if (_seg >= _path.Length - 1) { ReachEnd(); return; }
        }
        else
        {
            transform.position = Vector3.MoveTowards(cur, target, step);
        }

        progress += step;

        float dx = target.x - cur.x;
        if (dx > 0.01f && _facing < 0) { _facing = 1; transform.localScale = new Vector3(_scaleMag, _scaleMag, 1f); }
        else if (dx < -0.01f && _facing > 0) { _facing = -1; transform.localScale = new Vector3(-_scaleMag, _scaleMag, 1f); }
    }

    void Animate(float dt)
    {
        _animT += dt;
        float frameTime = 1f / 8f;
        if (_animT >= frameTime)
        {
            _animT -= frameTime;
            _frame++;
            if (_frames != null && _frames.Length > 0) _sr.sprite = _frames[_frame % _frames.Length];
        }
    }

    public void TakeDamage(float dmg, Color tint)
    {
        if (Dead) return;
        hp -= dmg;
        _flashColor = tint;
        _flashT = 0.12f;
        if (hp <= 0f) Die();
    }

    public void ApplySlow(float factor, float duration)
    {
        if (Dead) return;
        _speedMul = factor;
        _slowTimer = duration;
    }

    public void ApplyPoison(float dps, float duration)
    {
        if (Dead) return;
        _dotDps = dps;
        _dotTimer = duration;
    }

    void ReachEnd()
    {
        if (Dead) return;
        Dead = true;
        if (GameManager.I != null) GameManager.I.OnEnemyReachedEnd(this);
        Destroy(gameObject);
    }

    void Die()
    {
        if (Dead) return;
        Dead = true;
        if (GameManager.I != null) GameManager.I.OnEnemyKilled(this);
        Destroy(gameObject);
    }
}

// ============ 投射物 ============
public class Projectile : MonoBehaviour
{
    Enemy _target;
    float _damage;
    float _speed;
    float _splash;
    TowerInfo _info;
    Vector3 _lastPos;

    public static Projectile Create(Vector3 pos, Enemy target, float damage, float speed, float splash, TowerInfo info)
    {
        GameObject go = new GameObject("Projectile");
        go.transform.position = pos;
        Projectile p = go.AddComponent<Projectile>();
        p._target = target;
        p._damage = damage;
        p._speed = speed;
        p._splash = splash;
        p._info = info;
        p._lastPos = pos;

        SpriteRenderer sr = go.AddComponent<SpriteRenderer>();
        sr.sprite = ArtLoader.SpriteFromTexture(ArtLoader.WhiteCircle());
        sr.color = info.color;
        sr.sortingOrder = 20;
        float s = info.type == TowerType.Cannon ? 0.35f : 0.22f;
        go.transform.localScale = new Vector3(s, s, 1f);
        return p;
    }

    void Update()
    {
        if (_target == null || _target.Dead)
        {
            Destroy(gameObject);
            return;
        }
        _lastPos = _target.transform.position;
        Vector3 dir = _lastPos - transform.position;
        float dist = dir.magnitude;
        float step = _speed * Time.deltaTime;
        if (dist <= step + 0.15f)
        {
            Hit();
            return;
        }
        transform.position += dir.normalized * step;
    }

    void Hit()
    {
        if (GameManager.I == null) { Destroy(gameObject); return; }
        if (_splash > 0f)
            GameManager.I.AreaDamage(_lastPos, _splash, _damage, _info);
        else if (_target != null)
            GameManager.I.HitEnemy(_target, _damage, _info);

        Effect.Create(_lastPos, _info.color, 0.7f, 0.25f);
        Destroy(gameObject);
    }
}

// ============ 特效（扩散光圈） ============
public class Effect : MonoBehaviour
{
    SpriteRenderer _sr;
    float _life;
    float _maxLife = 0.3f;
    float _size = 1f;

    public static void Create(Vector3 pos, Color color, float size, float life)
    {
        GameObject go = new GameObject("Effect");
        go.transform.position = pos;
        Effect e = go.AddComponent<Effect>();
        e._sr = go.AddComponent<SpriteRenderer>();
        e._sr.sprite = ArtLoader.SpriteFromTexture(ArtLoader.WhiteCircle());
        e._sr.color = color;
        e._sr.sortingOrder = 30;
        e._size = size;
        e._maxLife = life;
        e._life = 0f;
    }

    void Update()
    {
        _life += Time.deltaTime;
        float t = Mathf.Clamp01(_life / _maxLife);
        float s = Mathf.Lerp(0.2f, _size, t);
        transform.localScale = new Vector3(s, s, 1f);
        if (_sr != null)
        {
            Color c = _sr.color;
            c.a = 1f - t;
            _sr.color = c;
        }
        if (_life >= _maxLife) Destroy(gameObject);
    }
}
