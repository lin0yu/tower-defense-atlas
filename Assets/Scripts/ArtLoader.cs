using System.Collections.Generic;
using UnityEngine;

// 运行时资源加载 + 图集自动切分工具。
// 所有贴图放在 Assets/Resources/Art/ 下，用文件名（不含扩展名）加载。
public static class ArtLoader
{
    static readonly Dictionary<string, Texture2D> _tex = new Dictionary<string, Texture2D>();
    static readonly Dictionary<string, Sprite[,]> _atlas = new Dictionary<string, Sprite[,]>();
    static readonly Dictionary<string, Sprite> _full = new Dictionary<string, Sprite>();

    static Texture2D _whiteCircle;
    static Texture2D _whiteSquare;
    static Texture2D _ring;

    public static Texture2D Tex(string name)
    {
        Texture2D t;
        if (_tex.TryGetValue(name, out t)) return t;
        t = Resources.Load<Texture2D>("Art/" + name);
        if (t == null) Debug.LogWarning("[ArtLoader] 找不到贴图: Art/" + name);
        _tex[name] = t;
        return t;
    }

    // 整张图作为一个 Sprite（用于背景 / 大地图 / 剧情 CG）
    public static Sprite Full(string name)
    {
        Sprite s;
        if (_full.TryGetValue(name, out s)) return s;
        Texture2D tex = Tex(name);
        if (tex == null) return null;
        s = Sprite.Create(tex, new Rect(0, 0, tex.width, tex.height), new Vector2(0.5f, 0.5f), 100f, 0, SpriteMeshType.FullRect);
        _full[name] = s;
        return s;
    }

    // 按 rows×cols 网格切图集，返回 [row, col]（row 0 = 最上面一行）
    public static Sprite[,] Atlas(string name, int rows, int cols)
    {
        string key = name + "|" + rows + "x" + cols;
        Sprite[,] arr;
        if (_atlas.TryGetValue(key, out arr)) return arr;

        Texture2D tex = Tex(name);
        if (tex == null) return null;

        int cw = tex.width / cols;
        int ch = tex.height / rows;
        arr = new Sprite[rows, cols];
        for (int r = 0; r < rows; r++)
        {
            for (int c = 0; c < cols; c++)
            {
                int x = c * cw;
                int y = tex.height - (r + 1) * ch; // 图片顶部为 row 0
                Sprite sp = Sprite.Create(tex, new Rect(x, y, cw, ch), new Vector2(0.5f, 0.5f), 100f, 0, SpriteMeshType.FullRect);
                sp.name = key + "#" + r + "_" + c;
                arr[r, c] = sp;
            }
        }
        _atlas[key] = arr;
        return arr;
    }

    public static Sprite SpriteFromTexture(Texture2D tex)
    {
        return Sprite.Create(tex, new Rect(0, 0, tex.width, tex.height), new Vector2(0.5f, 0.5f), 100f, 0, SpriteMeshType.FullRect);
    }

    // 生成的白色圆（用于投射物 / 光晕 / 塔位标记）
    public static Texture2D WhiteCircle()
    {
        if (_whiteCircle != null) return _whiteCircle;
        int size = 64;
        _whiteCircle = new Texture2D(size, size, TextureFormat.RGBA32, false);
        _whiteCircle.wrapMode = TextureWrapMode.Clamp;
        Color[] px = new Color[size * size];
        float r = size * 0.5f;
        for (int y = 0; y < size; y++)
        {
            for (int x = 0; x < size; x++)
            {
                float dx = x - r + 0.5f;
                float dy = y - r + 0.5f;
                float d = Mathf.Sqrt(dx * dx + dy * dy);
                px[y * size + x] = new Color(1, 1, 1, Mathf.Clamp01(r - d));
            }
        }
        _whiteCircle.SetPixels(px);
        _whiteCircle.Apply();
        return _whiteCircle;
    }

    // 生成的纯白方块（用于 UI 矩形填充）
    public static Texture2D WhiteSquare()
    {
        if (_whiteSquare != null) return _whiteSquare;
        _whiteSquare = new Texture2D(4, 4, TextureFormat.RGBA32, false);
        _whiteSquare.wrapMode = TextureWrapMode.Clamp;
        Color[] px = new Color[16];
        for (int i = 0; i < 16; i++) px[i] = Color.white;
        _whiteSquare.SetPixels(px);
        _whiteSquare.Apply();
        return _whiteSquare;
    }

    // 生成的白色圆环（用于塔位标记）
    public static Texture2D Ring()
    {
        if (_ring != null) return _ring;
        int size = 96;
        _ring = new Texture2D(size, size, TextureFormat.RGBA32, false);
        _ring.wrapMode = TextureWrapMode.Clamp;
        Color[] px = new Color[size * size];
        float r = size * 0.5f;
        float outer = r - 2f;
        float inner = r - 12f;
        for (int y = 0; y < size; y++)
        {
            for (int x = 0; x < size; x++)
            {
                float dx = x - r + 0.5f;
                float dy = y - r + 0.5f;
                float d = Mathf.Sqrt(dx * dx + dy * dy);
                float a = Mathf.Clamp01(outer - d) * Mathf.Clamp01(d - inner);
                px[y * size + x] = new Color(1, 1, 1, a);
            }
        }
        _ring.SetPixels(px);
        _ring.Apply();
        return _ring;
    }
}
