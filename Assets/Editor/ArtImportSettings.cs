using UnityEditor;
using UnityEngine;

// 自动为 Assets/Resources/Art 下的贴图设置正确的导入参数：
// - 不压缩 / 不生成 mipmap（保证图集颜色和边缘清晰）
// - 允许运行时切图（isReadable）
public class ArtImportSettings : AssetPostprocessor
{
    void OnPreprocessTexture()
    {
        string p = assetPath.Replace('\\', '/');
        if (!p.Contains("/Resources/Art/")) return;

        TextureImporter ti = (TextureImporter)assetImporter;
        ti.textureType = TextureImporterType.Default;
        ti.mipmapEnabled = false;
        ti.wrapMode = TextureWrapMode.Clamp;
        ti.filterMode = FilterMode.Bilinear;
        ti.maxTextureSize = 4096;
        ti.textureCompression = TextureImporterCompression.Uncompressed;
        ti.isReadable = true;
        ti.sRGBTexture = true;
        ti.alphaIsTransparency = true;
    }
}
