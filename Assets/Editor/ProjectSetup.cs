using System.Collections.Generic;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

// 菜单栏：Tools > 灵脉塔防 > 生成并打开主场景
// 一键创建带 GameRoot 的主场景，并加入 Build Settings。
public static class ProjectSetup
{
    [MenuItem("Tools/灵脉塔防/生成并打开主场景")]
    public static void CreateMainScene()
    {
        Scene scene = EditorSceneManager.NewScene(NewSceneSetup.DefaultGameObjects, NewSceneMode.Single);

        GameObject go = new GameObject("GameRoot");
        go.AddComponent<GameManager>();

        System.IO.Directory.CreateDirectory("Assets/Scenes");
        string path = "Assets/Scenes/Main.unity";
        EditorSceneManager.SaveScene(scene, path);

        List<EditorBuildSettingsScene> list = new List<EditorBuildSettingsScene>(EditorBuildSettings.scenes);
        bool exists = false;
        for (int i = 0; i < list.Count; i++)
            if (list[i].path == path) exists = true;
        if (!exists) list.Insert(0, new EditorBuildSettingsScene(path, true));
        EditorBuildSettings.scenes = list.ToArray();

        AssetDatabase.SaveAssets();
        AssetDatabase.Refresh();
        Debug.Log("[灵脉塔防] 已生成主场景: " + path + "  —— 直接按 Play 即可开始游戏。");
    }
}
