using UnityEngine;

// 无需手动搭场景：任何场景按 Play，都会自动创建 GameRoot 并启动游戏。
public static class GameBootstrap
{
    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
    static void Boot()
    {
        if (Object.FindObjectOfType<GameManager>() != null) return;
        GameObject go = new GameObject("GameRoot");
        go.AddComponent<GameManager>();
    }
}
