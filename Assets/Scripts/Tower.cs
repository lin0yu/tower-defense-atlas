using UnityEngine;

public class Tower : MonoBehaviour
{
    public TowerInfo info;
    public int level = 1;

    SpriteRenderer _sr;
    Sprite[,] _atlas;
    float _cd;
    int _spent;
    GameObject _rangeGo;

    public static Tower Create(Transform parent, Vector3 pos, TowerInfo info)
    {
        GameObject go = new GameObject("Tower_" + info.name);
        go.transform.SetParent(parent, false);
        go.transform.position = pos;
        Tower t = go.AddComponent<Tower>();
        t.Init(info);
        return t;
    }

    void Init(TowerInfo info)
    {
        this.info = info;
        _spent = info.cost;
        _sr = gameObject.AddComponent<SpriteRenderer>();
        _sr.sortingOrder = 5;
        _atlas = ArtLoader.Atlas(GameData.TOWER_ATLAS, GameData.TOWER_ATLAS_ROWS, GameData.TOWER_ATLAS_COLS);
        UpdateSprite();
        BuildRangeIndicator();
    }

    void UpdateSprite()
    {
        if (_atlas == null) return;
        int r = Mathf.Clamp(info.row, 0, _atlas.GetLength(0) - 1);
        int c = Mathf.Clamp(level - 1, 0, _atlas.GetLength(1) - 1);
        _sr.sprite = _atlas[r, c];
        FitHeight(1.7f);
    }

    void FitHeight(float h)
    {
        if (_sr.sprite == null) return;
        float sh = _sr.sprite.bounds.size.y;
        if (sh > 0.0001f) transform.localScale = new Vector3(h / sh, h / sh, 1f);
    }

    public float EffectiveDamage()
    {
        float mul = GameManager.I != null ? GameManager.I.damageMul : 1f;
        return info.damage * mul * (1f + 0.55f * (level - 1));
    }

    public float EffectiveRange()
    {
        float mul = GameManager.I != null ? GameManager.I.rangeMul : 1f;
        return info.range * mul + 0.35f * (level - 1);
    }

    public float EffectiveInterval()
    {
        float mul = GameManager.I != null ? GameManager.I.rateMul : 1f;
        return info.fireInterval / (mul * (1f + 0.18f * (level - 1)));
    }

    void Update()
    {
        if (GameManager.I == null || !GameManager.I.IsCombatActive) return;

        _cd -= Time.deltaTime;
        if (_cd > 0f) return;

        Enemy target = GameManager.I.FindTarget(transform.position, EffectiveRange());
        if (target == null) { _cd = 0.12f; return; }

        _cd = EffectiveInterval();
        Vector3 muzzle = transform.position + new Vector3(0f, 0.35f, 0f);
        Projectile.Create(muzzle, target, EffectiveDamage(), info.projectileSpeed, info.splashRadius, info);
    }

    public bool CanUpgrade { get { return level < 3; } }

    public int UpgradeCost()
    {
        return info.upgradeCost * level;
    }

    public bool TryUpgrade()
    {
        if (level >= 3) return false;
        int cost = UpgradeCost();
        if (GameManager.I == null || GameManager.I.gold < cost) return false;

        GameManager.I.gold -= cost;
        _spent += cost;
        level++;
        UpdateSprite();
        Effect.Create(transform.position, info.color, 1.8f, 0.35f);
        return true;
    }

    public int SellRefund()
    {
        return Mathf.RoundToInt(_spent * 0.6f);
    }

    public void Sell()
    {
        if (GameManager.I != null)
        {
            GameManager.I.gold += SellRefund();
            GameManager.I.OnTowerSold(this);
        }
        Destroy(gameObject);
    }

    void BuildRangeIndicator()
    {
        _rangeGo = new GameObject("Range");
        _rangeGo.transform.SetParent(transform, false);
        SpriteRenderer sr = _rangeGo.AddComponent<SpriteRenderer>();
        sr.sprite = ArtLoader.SpriteFromTexture(ArtLoader.Ring());
        sr.sortingOrder = 4;
        _rangeGo.SetActive(false);
    }

    public void SetSelected(bool on)
    {
        if (_rangeGo == null) return;
        _rangeGo.SetActive(on);
        if (!on) return;

        float d = EffectiveRange() * 2f;
        float baseD = 0.96f;
        float parentScale = Mathf.Abs(transform.localScale.x);
        if (parentScale < 0.0001f) parentScale = 1f;
        float s = (d / baseD) / parentScale;
        _rangeGo.transform.localScale = new Vector3(s, s, 1f);
        SpriteRenderer sr = _rangeGo.GetComponent<SpriteRenderer>();
        if (sr != null) sr.color = new Color(info.color.r, info.color.g, info.color.b, 0.45f);
    }

    void OnDestroy()
    {
        if (_rangeGo != null) Destroy(_rangeGo);
    }
}
