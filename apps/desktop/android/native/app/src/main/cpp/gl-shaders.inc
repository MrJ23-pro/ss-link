// Generado por shaders.mjs a partir de los programas de melonDS (GPL-3.0). No se edita a mano.
{0x14101da859db878cull, GL_VERTEX_SHADER, R"GLSL(#version 320 es

out vec2 fTexcoord;
in vec2 vPosition;

void main()
{
    fTexcoord = (vPosition + vec2(1.0)) * vec2(0.5, 0.375);
    gl_Position = vec4(vPosition, 0.0, 1.0);
}
)GLSL"},
{0x1dddb30c0a69c176ull, GL_VERTEX_SHADER, R"GLSL(#version 320 es

struct sOAM
{
    ivec2 Position;
    uvec2 Flip;
    ivec2 Size;
    ivec2 BoundSize;
    int OBJMode;
    int Type;
    int PalOffset;
    int TileOffset;
    int TileStride;
    int Rotscale;
    int BGPrio;
    uint Mosaic;
};

layout(std140) uniform ubSpriteConfig
{
    int uVRAMMask;
    ivec4 uRotscale[32];
    sOAM uOAM[128];
} _22;

in int vSpriteIndex;
in ivec2 vPosition;
out vec2 fPosition;
flat out int fSpriteIndex;
in ivec2 vTexcoord;
out vec2 fTexcoord;

void main()
{
    vec2 sprsize = vec2(_22.uOAM[vSpriteIndex].BoundSize);
    vec2 fbsize = vec2(256.0, 192.0);
    int totalprio = (_22.uOAM[vSpriteIndex].BGPrio * 128) + vSpriteIndex;
    float z = float(totalprio) / 512.0;
    gl_Position = vec4(((vec2(vPosition) * 2.0) / fbsize) - vec2(1.0), z, 1.0);
    fPosition = vec2(vPosition);
    fSpriteIndex = vSpriteIndex;
    if (_22.uOAM[vSpriteIndex].Rotscale == (-1))
    {
        vec2 tmp = vec2(vTexcoord) * sprsize;
        fTexcoord = mix(tmp, sprsize - tmp, notEqual(_22.uOAM[vSpriteIndex].Flip, uvec2(0u)));
    }
    else
    {
        fTexcoord = (vec2(vTexcoord) * sprsize) - (sprsize / vec2(2.0));
    }
}
)GLSL"},
{0x36dd4505724bb6bcull, GL_VERTEX_SHADER, R"GLSL(#version 320 es

uniform int uScaleFactor;

in vec2 vPosition;
out vec4 fTexcoord;

void main()
{
    gl_Position = vec4((vPosition * 2.0) - vec2(1.0), 0.0, 1.0);
    vec2 _36 = vPosition * vec2(256.0, 192.0);
    fTexcoord.x = _36.x;
    fTexcoord.y = _36.y;
    vec4 _43 = fTexcoord;
    vec2 _49 = _43.xy * float(uScaleFactor);
    fTexcoord.z = _49.x;
    fTexcoord.w = _49.y;
}
)GLSL"},
{0x3e791850eb9d976eull, GL_FRAGMENT_SHADER, R"GLSL(#version 320 es
precision highp float;
precision highp int;

layout(std140) uniform ubFinalPassConfig
{
    uvec4 uScreenSwap[48];
    int uScaleFactor;
    int uAuxLayer;
    int uDispModeA;
    int uDispModeB;
    int uBrightModeA;
    int uBrightModeB;
    int uBrightFactorA;
    int uBrightFactorB;
    highp float uAuxColorFactor;
} _93;

uniform highp sampler2D MainInputTexA;
uniform highp sampler2D MainInputTexB;
uniform highp sampler2DArray AuxInputTex;

in highp vec3 fTexcoord;
out highp vec4 oTopColor;
out highp vec4 oBottomColor;

ivec3 MasterBrightness(inout ivec3 color, int brightmode, int evy)
{
    if (brightmode == 1)
    {
        color += (((ivec3(63) - color) * ivec3(evy)) >> ivec3(4));
    }
    else
    {
        if (brightmode == 2)
        {
            color -= (((color * ivec3(evy)) + ivec3(15)) >> ivec3(4));
        }
    }
    return color;
}

void main()
{
    ivec4 col_main = ivec4(texture(MainInputTexA, fTexcoord.xy, 0.0) * 255.0) >> ivec4(2);
    ivec4 col_sub = ivec4(texture(MainInputTexB, fTexcoord.xy, 0.0) * 255.0) >> ivec4(2);
    ivec3 output_main;
    if (_93.uDispModeA == 0)
    {
        output_main = ivec3(63);
    }
    else
    {
        if (_93.uDispModeA == 1)
        {
            output_main = col_main.xyz;
        }
        else
        {
            output_main = ivec3(texture(AuxInputTex, vec3(fTexcoord.xz, float(_93.uAuxLayer))).xyz * _93.uAuxColorFactor);
        }
    }
    ivec3 output_sub;
    if (_93.uDispModeB == 0)
    {
        output_sub = ivec3(63);
    }
    else
    {
        output_sub = col_sub.xyz;
    }
    if (_93.uDispModeA != 0)
    {
        ivec3 param = output_main;
        int param_1 = _93.uBrightModeA;
        int param_2 = _93.uBrightFactorA;
        ivec3 _158 = MasterBrightness(param, param_1, param_2);
        output_main = _158;
    }
    if (_93.uDispModeB != 0)
    {
        ivec3 param_3 = output_sub;
        int param_4 = _93.uBrightModeB;
        int param_5 = _93.uBrightFactorB;
        ivec3 _174 = MasterBrightness(param_3, param_4, param_5);
        output_sub = _174;
    }
    output_main = (output_main << ivec3(2)) | (output_main >> ivec3(6));
    output_sub = (output_sub << ivec3(2)) | (output_sub >> ivec3(6));
    int line = int(fTexcoord.y * 192.0);
    bool swapbit = _93.uScreenSwap[line >> 2][line & 3] != 0u;
    if (!swapbit)
    {
        oTopColor = vec4(vec3(output_sub) / vec3(255.0), 1.0);
        oBottomColor = vec4(vec3(output_main) / vec3(255.0), 1.0);
    }
    else
    {
        oTopColor = vec4(vec3(output_main) / vec3(255.0), 1.0);
        oBottomColor = vec4(vec3(output_sub) / vec3(255.0), 1.0);
    }
}
)GLSL"},
{0x43bc335801aa6be8ull, GL_FRAGMENT_SHADER, R"GLSL(#version 320 es
precision highp float;
precision highp int;

struct sBGConfig
{
    ivec2 Size;
    int Type;
    int PalOffset;
    int TileOffset;
    int MapOffset;
    uint Clamp;
};

layout(std140) uniform ubBGConfig
{
    int uVRAMMask;
    sBGConfig uBGConfig[4];
} _38;

uniform highp sampler2D PalTex;
uniform highp usampler2D VRAMTex;
uniform int uCurBG;

out highp vec4 oColor;
in highp vec2 fTexcoord;

int VRAMRead16(int addr)
{
    ivec2 coord = ivec2(addr & 1023, (addr >> 10) & _38.uVRAMMask);
    int lo = int(texelFetch(VRAMTex, coord, 0).x);
    int hi = int(texelFetch(VRAMTex, coord + ivec2(1, 0), 0).x);
    return lo | (hi << 8);
}

int VRAMRead8(int addr)
{
    ivec2 coord = ivec2(addr & 1023, (addr >> 10) & _38.uVRAMMask);
    int val = int(texelFetch(VRAMTex, coord, 0).x);
    return val;
}

highp vec4 GetBGPalEntry(int layer, int pal, int id)
{
    ivec2 coord = ivec2(id, _38.uBGConfig[layer].PalOffset + pal);
    highp vec4 col = texelFetch(PalTex, coord, 0);
    highp vec4 _61 = col;
    highp vec3 _63 = _61.xyz * 0.984126985073089599609375;
    col.x = _63.x;
    col.y = _63.y;
    col.z = _63.z;
    col.y += ((col.w * 1.0) / 63.0);
    return col;
}

highp vec4 GetBGLayerPixel(int layer, ivec2 coord)
{
    highp vec4 ret;
    if (_38.uBGConfig[layer].Type == 0)
    {
        int mapoffset = (_38.uBGConfig[layer].MapOffset + (((coord.x >> 3) & 31) << 1)) + (((coord.y >> 3) & 31) << 6);
        if (_38.uBGConfig[layer].Size.y == 512)
        {
            if (_38.uBGConfig[layer].Size.x == 512)
            {
                mapoffset += ((((coord.x >> 8) & 1) << 11) + (((coord.y >> 8) & 1) << 12));
            }
            else
            {
                mapoffset += (((coord.y >> 8) & 1) << 11);
            }
        }
        else
        {
            if (_38.uBGConfig[layer].Size.x == 512)
            {
                mapoffset += (((coord.x >> 8) & 1) << 11);
            }
        }
        int param = mapoffset;
        int mapval = VRAMRead16(param);
        int tileoffset = (_38.uBGConfig[layer].TileOffset << 1) + ((mapval & 1023) << 6);
        if ((mapval & 1024) != 0)
        {
            tileoffset += (7 - (coord.x & 7));
        }
        else
        {
            tileoffset += (coord.x & 7);
        }
        if ((mapval & 2048) != 0)
        {
            tileoffset += ((7 - (coord.y & 7)) << 3);
        }
        else
        {
            tileoffset += ((coord.y & 7) << 3);
        }
        int param_1 = tileoffset >> 1;
        int col = VRAMRead8(param_1);
        if ((tileoffset & 1) != 0)
        {
            col = col >> 4;
        }
        else
        {
            col &= 15;
        }
        col += ((mapval >> 12) << 4);
        int param_2 = layer;
        int param_3 = 0;
        int param_4 = col;
        ret = GetBGPalEntry(param_2, param_3, param_4);
        ret.w = float(((col & 15) == 0) ? 0 : 1);
    }
    else
    {
        if (_38.uBGConfig[layer].Type == 1)
        {
            int mapoffset_1 = (_38.uBGConfig[layer].MapOffset + (((coord.x >> 3) & 31) << 1)) + (((coord.y >> 3) & 31) << 6);
            if (_38.uBGConfig[layer].Size.y == 512)
            {
                if (_38.uBGConfig[layer].Size.x == 512)
                {
                    mapoffset_1 += ((((coord.x >> 8) & 1) << 11) + (((coord.y >> 8) & 1) << 12));
                }
                else
                {
                    mapoffset_1 += (((coord.y >> 8) & 1) << 11);
                }
            }
            else
            {
                if (_38.uBGConfig[layer].Size.x == 512)
                {
                    mapoffset_1 += (((coord.x >> 8) & 1) << 11);
                }
            }
            int param_5 = mapoffset_1;
            int mapval_1 = VRAMRead16(param_5);
            int tileoffset_1 = _38.uBGConfig[layer].TileOffset + ((mapval_1 & 1023) << 6);
            if ((mapval_1 & 1024) != 0)
            {
                tileoffset_1 += (7 - (coord.x & 7));
            }
            else
            {
                tileoffset_1 += (coord.x & 7);
            }
            if ((mapval_1 & 2048) != 0)
            {
                tileoffset_1 += ((7 - (coord.y & 7)) << 3);
            }
            else
            {
                tileoffset_1 += ((coord.y & 7) << 3);
            }
            int param_6 = tileoffset_1;
            int col_1 = VRAMRead8(param_6);
            int _436;
            if (_38.uBGConfig[layer].PalOffset != 0)
            {
                _436 = mapval_1 >> 12;
            }
            else
            {
                _436 = 0;
            }
            int pal = _436;
            int param_7 = layer;
            int param_8 = pal;
            int param_9 = col_1;
            ret = GetBGPalEntry(param_7, param_8, param_9);
            ret.w = float((col_1 == 0) ? 0 : 1);
        }
        else
        {
            if (_38.uBGConfig[layer].Type == 2)
            {
                int mapoffset_2 = (_38.uBGConfig[layer].MapOffset + (coord.x >> 3)) + ((coord.y >> 3) * (_38.uBGConfig[layer].Size.x >> 3));
                int param_10 = mapoffset_2;
                int mapval_2 = VRAMRead8(param_10);
                int tileoffset_2 = _38.uBGConfig[layer].TileOffset + (mapval_2 << 6);
                tileoffset_2 += ((coord.y & 7) << 3);
                tileoffset_2 += (coord.x & 7);
                int param_11 = tileoffset_2;
                int col_2 = VRAMRead8(param_11);
                int param_12 = layer;
                int param_13 = 0;
                int param_14 = col_2;
                ret = GetBGPalEntry(param_12, param_13, param_14);
                ret.w = float((col_2 == 0) ? 0 : 1);
            }
            else
            {
                if (_38.uBGConfig[layer].Type == 3)
                {
                    int mapoffset_3 = _38.uBGConfig[layer].MapOffset + (((coord.x >> 3) + ((coord.y >> 3) * (_38.uBGConfig[layer].Size.x >> 3))) << 1);
                    int param_15 = mapoffset_3;
                    int mapval_3 = VRAMRead16(param_15);
                    int tileoffset_3 = _38.uBGConfig[layer].TileOffset + ((mapval_3 & 1023) << 6);
                    if ((mapval_3 & 1024) != 0)
                    {
                        tileoffset_3 += (7 - (coord.x & 7));
                    }
                    else
                    {
                        tileoffset_3 += (coord.x & 7);
                    }
                    if ((mapval_3 & 2048) != 0)
                    {
                        tileoffset_3 += ((7 - (coord.y & 7)) << 3);
                    }
                    else
                    {
                        tileoffset_3 += ((coord.y & 7) << 3);
                    }
                    int param_16 = tileoffset_3;
                    int col_3 = VRAMRead8(param_16);
                    int _598;
                    if (_38.uBGConfig[layer].PalOffset != 0)
                    {
                        _598 = mapval_3 >> 12;
                    }
                    else
                    {
                        _598 = 0;
                    }
                    int pal_1 = _598;
                    int param_17 = layer;
                    int param_18 = pal_1;
                    int param_19 = col_3;
                    ret = GetBGPalEntry(param_17, param_18, param_19);
                    ret.w = float((col_3 == 0) ? 0 : 1);
                }
                else
                {
                    if (_38.uBGConfig[layer].Type == 4)
                    {
                        int mapoffset_4 = (_38.uBGConfig[layer].MapOffset + coord.x) + (coord.y * _38.uBGConfig[layer].Size.x);
                        int param_20 = mapoffset_4;
                        int col_4 = VRAMRead8(param_20);
                        int param_21 = layer;
                        int param_22 = 0;
                        int param_23 = col_4;
                        ret = GetBGPalEntry(param_21, param_22, param_23);
                        ret.w = float((col_4 == 0) ? 0 : 1);
                    }
                    else
                    {
                        if (_38.uBGConfig[layer].Type == 5)
                        {
                            int mapoffset_5 = _38.uBGConfig[layer].MapOffset + ((coord.x + (coord.y * _38.uBGConfig[layer].Size.x)) << 1);
                            int param_24 = mapoffset_5;
                            int col_5 = VRAMRead16(param_24);
                            ret.x = float((col_5 << 1) & 62) / 63.0;
                            ret.y = float((col_5 >> 4) & 62) / 63.0;
                            ret.z = float((col_5 >> 9) & 62) / 63.0;
                            ret.w = float(col_5 >> 15);
                        }
                    }
                }
            }
        }
    }
    return ret;
}

void main()
{
    int param = uCurBG;
    ivec2 param_1 = ivec2(fTexcoord);
    oColor = GetBGLayerPixel(param, param_1);
}
)GLSL"},
{0x4536e54bfe8399faull, GL_FRAGMENT_SHADER, R"GLSL(#version 320 es
precision highp float;
precision highp int;

struct sOAM
{
    ivec2 Position;
    uvec2 Flip;
    ivec2 Size;
    ivec2 BoundSize;
    int OBJMode;
    int Type;
    int PalOffset;
    int TileOffset;
    int TileStride;
    int Rotscale;
    int BGPrio;
    uint Mosaic;
};

layout(std140) uniform ubSpriteConfig
{
    int uVRAMMask;
    ivec4 uRotscale[32];
    sOAM uOAM[128];
} _62;

layout(std140) uniform ubSpriteScanlineConfig
{
    ivec4 uMosaicLine[48];
} _88;

uniform highp sampler2D SpriteTex;
uniform bool uRenderTransparent;
uniform highp sampler2DArray Capture256Tex;
uniform highp sampler2DArray Capture128Tex;

in highp vec2 fTexcoord;
flat in int fSpriteIndex;
in highp vec2 fPosition;
out highp vec4 oColor;
out highp vec4 oFlags;

highp vec4 GetSpritePixel(int sprite, highp vec2 coord)
{
    ivec2 basecoord = ivec2((sprite & 15) * 64, (sprite >> 4) * 64);
    return texelFetch(SpriteTex, basecoord + ivec2(coord), 0);
}

void main()
{
    highp vec4 flags = vec4(0.0);
    highp vec2 coord = fTexcoord;
    if (_62.uOAM[fSpriteIndex].Mosaic != 0u)
    {
        int line = int(fPosition.y);
        int mosline = _88.uMosaicLine[line >> 2][line & 3];
        highp float ymin = 0.0;
        if (_62.uOAM[fSpriteIndex].Rotscale != (-1))
        {
            ymin = (-float(_62.uOAM[fSpriteIndex].Size.y)) / 2.0;
        }
        highp float mosy = coord.y - float(line - mosline);
        if (coord.y >= ymin)
        {
            coord.y = max(mosy, ymin);
        }
    }
    if (_62.uOAM[fSpriteIndex].Rotscale != (-1))
    {
        highp vec2 sprsize = vec2(_62.uOAM[fSpriteIndex].Size);
        highp vec4 rotscale = vec4(_62.uRotscale[_62.uOAM[fSpriteIndex].Rotscale]) / vec4(256.0);
        highp mat2 rsmatrix = mat2(vec2(rotscale.xy), vec2(rotscale.zw));
        coord = (coord * rsmatrix) + (sprsize / vec2(2.0));
        if (any(lessThan(coord, vec2(0.0))))
        {
            discard;
        }
        if (any(greaterThanEqual(coord, sprsize)))
        {
            discard;
        }
    }
    if (uRenderTransparent)
    {
        if (_62.uOAM[fSpriteIndex].Mosaic != 0u)
        {
            flags.y = 1.0;
        }
        flags.w = float(_62.uOAM[fSpriteIndex].BGPrio) / 255.0;
        oColor = vec4(0.0);
        oFlags = flags;
        return;
    }
    highp vec4 col;
    if (_62.uOAM[fSpriteIndex].Type == 3)
    {
        coord += vec2(ivec2(_62.uOAM[fSpriteIndex].TileOffset) >> ivec2(1, 8));
        coord *= 0.0078125;
        col = texture(Capture256Tex, vec3(fract(coord), float(_62.uOAM[fSpriteIndex].TileStride)));
    }
    else
    {
        if (_62.uOAM[fSpriteIndex].Type == 4)
        {
            coord += vec2(ivec2(_62.uOAM[fSpriteIndex].TileOffset) >> ivec2(1, 9));
            coord *= 0.00390625;
            col = texture(Capture256Tex, vec3(fract(coord), float(_62.uOAM[fSpriteIndex].TileStride)));
        }
        else
        {
            int param = fSpriteIndex;
            highp vec2 param_1 = coord;
            col = GetSpritePixel(param, param_1);
        }
    }
    if (col.w == 0.0)
    {
        discard;
    }
    if (_62.uOAM[fSpriteIndex].OBJMode == 2)
    {
        flags.z = 1.0;
    }
    else
    {
        if (_62.uOAM[fSpriteIndex].OBJMode == 1)
        {
            flags.x = 0.0039215688593685626983642578125;
        }
        else
        {
            if (_62.uOAM[fSpriteIndex].OBJMode == 3)
            {
                col.w = float(_62.uOAM[fSpriteIndex].PalOffset) / 31.0;
                flags.x = 0.007843137718737125396728515625;
            }
        }
        if (_62.uOAM[fSpriteIndex].Mosaic != 0u)
        {
            flags.y = 1.0;
        }
        flags.w = float(_62.uOAM[fSpriteIndex].BGPrio) / 255.0;
    }
    oColor = col;
    oFlags = flags;
}
)GLSL"},
{0x495d0be202ce7a98ull, GL_FRAGMENT_SHADER, R"GLSL(#version 320 es
precision highp float;
precision highp int;

layout(std140) uniform uConfig
{
    highp vec2 uScreenSize;
    int uDispCnt;
    highp vec4 uToonColors[32];
    highp vec4 uEdgeColors[8];
    highp vec4 uFogColor;
    highp float uFogDensity[34];
    int uFogOffset;
    int uFogShift;
} _46;

uniform highp usampler2DArray CurTexture;
uniform highp sampler2DArray Capture128Texture;
uniform highp sampler2DArray Capture256Texture;
uniform int uRenderMode;

in highp vec4 fColor;
flat in ivec3 fPolygonAttr;
in highp vec2 fTexcoord;
out highp vec4 oColor;
out highp vec4 oAttr;

highp vec4 FinalColor()
{
    highp vec4 vcol = fColor;
    int blendmode = (fPolygonAttr.x >> 4) & 3;
    if (blendmode == 2)
    {
        if ((_46.uDispCnt & 2) == 0)
        {
            highp vec3 tooncolor = _46.uToonColors[int(vcol.x * 31.0)].xyz;
            vcol.x = tooncolor.x;
            vcol.y = tooncolor.y;
            vcol.z = tooncolor.z;
        }
        else
        {
            highp vec4 _79 = vcol;
            vcol.x = _79.xxx.x;
            vcol.y = _79.xxx.y;
            vcol.z = _79.xxx.z;
        }
    }
    highp vec4 col;
    if (fPolygonAttr.y == 65535)
    {
        col = vcol;
    }
    else
    {
        highp vec3 texcoord = vec3(fTexcoord, float(fPolygonAttr.y));
        highp vec4 tcol;
        if (fPolygonAttr.z == 0)
        {
            tcol = vec4(texture(CurTexture, texcoord)) / vec4(63.0, 63.0, 63.0, 31.0);
        }
        else
        {
            if (fPolygonAttr.z == 1)
            {
                tcol = texture(Capture128Texture, texcoord);
            }
            else
            {
                tcol = texture(Capture256Texture, texcoord);
            }
        }
        if ((blendmode & 1) != 0)
        {
            highp vec3 _160 = (tcol.xyz * tcol.w) + (vcol.xyz * (1.0 - tcol.w));
            col.x = _160.x;
            col.y = _160.y;
            col.z = _160.z;
            col.w = vcol.w;
        }
        else
        {
            col = vcol * tcol;
        }
    }
    if (blendmode == 2)
    {
        if ((_46.uDispCnt & 2) != 0)
        {
            highp vec3 tooncolor_1 = _46.uToonColors[int(vcol.x * 31.0)].xyz;
            highp vec4 _192 = col;
            highp vec3 _197 = min(_192.xyz + tooncolor_1, vec3(1.0));
            col.x = _197.x;
            col.y = _197.y;
            col.z = _197.z;
        }
    }
    return col;
}

void main()
{
    if (uRenderMode == 2)
    {
        oColor = vec4(0.0, 0.0, 0.0, 1.0);
    }
    else
    {
        highp vec4 col = FinalColor();
        if (uRenderMode == 0)
        {
            if (col.w < 0.983870983123779296875)
            {
                discard;
            }
            oAttr.x = float((fPolygonAttr.x >> 24) & 63) / 63.0;
            oAttr.y = 0.0;
            oAttr.z = float((fPolygonAttr.x >> 15) & 1);
            oAttr.w = 1.0;
        }
        else
        {
            if (col.w < 0.01612903177738189697265625)
            {
                discard;
            }
            if (col.w >= 0.983870983123779296875)
            {
                discard;
            }
            oAttr.z = 0.0;
            oAttr.w = 1.0;
        }
        oColor = col;
    }
}
)GLSL"},
{0x4f89a54b365fc2b1ull, GL_FRAGMENT_SHADER, R"GLSL(#version 320 es
precision highp float;
precision highp int;

layout(std140) uniform uConfig
{
    highp vec2 uScreenSize;
    int uDispCnt;
    highp vec4 uToonColors[32];
    highp vec4 uEdgeColors[8];
    highp vec4 uFogColor;
    highp float uFogDensity[34];
    int uFogOffset;
    int uFogShift;
} _46;

uniform highp usampler2DArray CurTexture;
uniform highp sampler2DArray Capture128Texture;
uniform highp sampler2DArray Capture256Texture;
uniform int uRenderMode;

in highp vec4 fColor;
flat in ivec3 fPolygonAttr;
in highp vec2 fTexcoord;
out highp vec4 oColor;
out highp vec4 oAttr;
in highp float fZ;

highp vec4 FinalColor()
{
    highp vec4 vcol = fColor;
    int blendmode = (fPolygonAttr.x >> 4) & 3;
    if (blendmode == 2)
    {
        if ((_46.uDispCnt & 2) == 0)
        {
            highp vec3 tooncolor = _46.uToonColors[int(vcol.x * 31.0)].xyz;
            vcol.x = tooncolor.x;
            vcol.y = tooncolor.y;
            vcol.z = tooncolor.z;
        }
        else
        {
            highp vec4 _79 = vcol;
            vcol.x = _79.xxx.x;
            vcol.y = _79.xxx.y;
            vcol.z = _79.xxx.z;
        }
    }
    highp vec4 col;
    if (fPolygonAttr.y == 65535)
    {
        col = vcol;
    }
    else
    {
        highp vec3 texcoord = vec3(fTexcoord, float(fPolygonAttr.y));
        highp vec4 tcol;
        if (fPolygonAttr.z == 0)
        {
            tcol = vec4(texture(CurTexture, texcoord)) / vec4(63.0, 63.0, 63.0, 31.0);
        }
        else
        {
            if (fPolygonAttr.z == 1)
            {
                tcol = texture(Capture128Texture, texcoord);
            }
            else
            {
                tcol = texture(Capture256Texture, texcoord);
            }
        }
        if ((blendmode & 1) != 0)
        {
            highp vec3 _160 = (tcol.xyz * tcol.w) + (vcol.xyz * (1.0 - tcol.w));
            col.x = _160.x;
            col.y = _160.y;
            col.z = _160.z;
            col.w = vcol.w;
        }
        else
        {
            col = vcol * tcol;
        }
    }
    if (blendmode == 2)
    {
        if ((_46.uDispCnt & 2) != 0)
        {
            highp vec3 tooncolor_1 = _46.uToonColors[int(vcol.x * 31.0)].xyz;
            highp vec4 _192 = col;
            highp vec3 _197 = min(_192.xyz + tooncolor_1, vec3(1.0));
            col.x = _197.x;
            col.y = _197.y;
            col.z = _197.z;
        }
    }
    return col;
}

void main()
{
    if (uRenderMode == 2)
    {
        oColor = vec4(0.0, 0.0, 0.0, 1.0);
    }
    else
    {
        highp vec4 col = FinalColor();
        if (uRenderMode == 0)
        {
            if (col.w < 0.983870983123779296875)
            {
                discard;
            }
            oAttr.x = float((fPolygonAttr.x >> 24) & 63) / 63.0;
            oAttr.y = 0.0;
            oAttr.z = float((fPolygonAttr.x >> 15) & 1);
            oAttr.w = 1.0;
        }
        else
        {
            if (col.w < 0.01612903177738189697265625)
            {
                discard;
            }
            if (col.w >= 0.983870983123779296875)
            {
                discard;
            }
            oAttr.z = 0.0;
            oAttr.w = 1.0;
        }
        oColor = col;
    }
    gl_FragDepth = fZ;
}
)GLSL"},
{0x6151fc1de9292125ull, GL_VERTEX_SHADER, R"GLSL(#version 320 es

in vec2 vPosition;
out vec2 fTexcoord;

void main()
{
    gl_Position = vec4((vPosition * 2.0) - vec2(1.0), 0.0, 1.0);
    fTexcoord = vPosition;
}
)GLSL"},
{0x64d088d119a43f83ull, GL_VERTEX_SHADER, R"GLSL(#version 320 es

layout(std140) uniform ubCaptureConfig
{
    vec2 uInvCaptureSize;
    int uSrcALayer;
    int uSrcBLayer;
    int uSrcBOffset;
    int uDstMode;
    ivec2 uBlendFactors;
    vec4 uSrcAOffset[48];
    float uSrcBColorFactor;
} _22;

in ivec2 vPosition;
out vec4 fTexcoord;
in ivec2 vTexcoord;

void main()
{
    vec2 pos = vec2(vPosition) * _22.uInvCaptureSize.xx;
    gl_Position = vec4((pos * 2.0) - vec2(1.0), 0.0, 1.0);
    vec2 _53 = vec2(vTexcoord) / vec2(256.0, 192.0);
    fTexcoord.x = _53.x;
    fTexcoord.y = _53.y;
    fTexcoord.z = float(vTexcoord.y);
    fTexcoord.w = float(vTexcoord.y + _22.uSrcBOffset) / 256.0;
}
)GLSL"},
{0x6dbeb25bbff800e1ull, GL_VERTEX_SHADER, R"GLSL(#version 320 es

uniform uint uDepth;

in vec2 vPosition;

void main()
{
    float fdepth = (float(uDepth) / 8388608.0) - 1.0;
    gl_Position = vec4(vPosition, fdepth, 1.0);
}
)GLSL"},
{0x6f1fdbe1b8938095ull, GL_FRAGMENT_SHADER, R"GLSL(#version 320 es
precision highp float;
precision highp int;

uniform highp vec2 uClearBitmapOffset;
uniform highp usampler2D ClearBitmapColor;
uniform highp usampler2D ClearBitmapDepth;
uniform uint uOpaquePolyID;

in highp vec2 fTexcoord;
out highp vec4 oColor;
out highp vec4 oAttr;

void main()
{
    highp vec2 pos = fTexcoord + uClearBitmapOffset;
    highp vec4 color = vec4(texture(ClearBitmapColor, pos)) / vec4(63.0, 63.0, 63.0, 31.0);
    uint depth = texture(ClearBitmapDepth, pos).x;
    highp float fdepth = float(depth & 16777215u) / 16777216.0;
    oColor = color;
    oAttr.x = float(uOpaquePolyID) / 63.0;
    oAttr.y = 0.0;
    oAttr.z = float(depth >> uint(24));
    oAttr.w = 1.0;
    gl_FragDepth = fdepth;
}
)GLSL"},
{0x7af7d08b3f54a919ull, GL_VERTEX_SHADER, R"GLSL(#version 320 es

layout(std140) uniform uConfig
{
    vec2 uScreenSize;
    uint u3DScale;
    uint uFilterMode;
    vec4 cursorPos;
    uint cursorVisible;
} _19;

in vec2 vPosition;
out vec3 fTexcoord;
in vec3 vTexcoord;

void main()
{
    vec2 _28 = ((vPosition * 2.0) / _19.uScreenSize) - vec2(1.0);
    vec4 fpos;
    fpos.x = _28.x;
    fpos.y = _28.y;
    fpos.y *= (-1.0);
    fpos.z = 0.0;
    fpos.w = 1.0;
    gl_Position = fpos;
    fTexcoord = vTexcoord;
}
)GLSL"},
{0x9611f5d6a1d798a5ull, GL_VERTEX_SHADER, R"GLSL(#version 320 es

in vec2 vPosition;

void main()
{
    gl_Position = vec4(vPosition, 0.0, 1.0);
}
)GLSL"},
{0xaacc387f1661d9fcull, GL_VERTEX_SHADER, R"GLSL(#version 320 es

struct sBGConfig
{
    ivec2 Size;
    int Type;
    int PalOffset;
    int TileOffset;
    int MapOffset;
    uint Clamp;
};

layout(std140) uniform ubBGConfig
{
    int uVRAMMask;
    sBGConfig uBGConfig[4];
} _40;

uniform int uCurBG;

in vec2 vPosition;
out vec2 fTexcoord;

void main()
{
    gl_Position = vec4((vPosition * 2.0) - vec2(1.0), 0.0, 1.0);
    fTexcoord = vPosition * vec2(_40.uBGConfig[uCurBG].Size);
}
)GLSL"},
{0xadd4f01608c94b18ull, GL_FRAGMENT_SHADER, R"GLSL(#version 320 es
precision highp float;
precision highp int;

layout(std140) uniform ubCaptureConfig
{
    highp vec2 uInvCaptureSize;
    int uSrcALayer;
    int uSrcBLayer;
    int uSrcBOffset;
    int uDstMode;
    ivec2 uBlendFactors;
    highp vec4 uSrcAOffset[48];
    highp float uSrcBColorFactor;
} _27;

uniform highp sampler2D InputTexA;
uniform highp sampler2DArray InputTexB;

in highp vec4 fTexcoord;
out highp vec4 oColor;

void main()
{
    highp vec2 coordA = fTexcoord.xy;
    highp vec3 coordB = vec3(fTexcoord.xw, float(_27.uSrcBLayer));
    if (_27.uSrcALayer == 1)
    {
        int line = int(fTexcoord.z);
        coordA.x += _27.uSrcAOffset[line >> 2][line & 3];
    }
    ivec4 cap_out;
    if (_27.uDstMode == 0)
    {
        cap_out = ivec4(texture(InputTexA, coordA) * 255.0);
    }
    else
    {
        if (_27.uDstMode == 1)
        {
            cap_out = ivec4(texture(InputTexB, coordB) * _27.uSrcBColorFactor);
        }
        else
        {
            ivec4 srcA = ivec4(texture(InputTexA, coordA) * 255.0) >> ivec4(3);
            ivec4 srcB = ivec4(texture(InputTexB, coordB) * _27.uSrcBColorFactor) >> ivec4(3);
            int eva = _27.uBlendFactors.x;
            int evb = _27.uBlendFactors.y;
            int aa = int(srcA.w > 0);
            int ab = int(srcB.w > 0);
            ivec3 _163 = ((((srcA.xyz * ivec3(aa)) * ivec3(eva)) + ((srcB.xyz * ivec3(ab)) * ivec3(evb))) + ivec3(8)) >> ivec3(4);
            cap_out.x = _163.x;
            cap_out.y = _163.y;
            cap_out.z = _163.z;
            ivec4 _170 = cap_out;
            ivec3 _176 = min(_170.xyz, ivec3(31)) << ivec3(3);
            cap_out.x = _176.x;
            cap_out.y = _176.y;
            cap_out.z = _176.z;
            cap_out.w = ((eva > 0) ? aa : 0) | ((evb > 0) ? ab : 0);
        }
    }
    oColor = vec4(vec3(cap_out.xyz) / vec3(255.0), float(cap_out.w > 0));
}
)GLSL"},
{0xb77f1fe7bf21d6fdull, GL_VERTEX_SHADER, R"GLSL(#version 320 es

layout(std140) uniform ubFinalPassConfig
{
    uvec4 uScreenSwap[48];
    int uScaleFactor;
    int uAuxLayer;
    int uDispModeA;
    int uDispModeB;
    int uBrightModeA;
    int uBrightModeB;
    int uBrightFactorA;
    int uBrightFactorB;
    float uAuxColorFactor;
} _43;

in vec2 vPosition;
out vec3 fTexcoord;

void main()
{
    gl_Position = vec4(vPosition, 0.0, 1.0);
    fTexcoord = (vPosition.xyy + vec3(1.0)) * vec3(0.5, 0.5, 0.375);
}
)GLSL"},
{0xc3a4acbd05b1b91cull, GL_FRAGMENT_SHADER, R"GLSL(#version 320 es
precision highp float;
precision highp int;

struct sOAM
{
    ivec2 Position;
    uvec2 Flip;
    ivec2 Size;
    ivec2 BoundSize;
    int OBJMode;
    int Type;
    int PalOffset;
    int TileOffset;
    int TileStride;
    int Rotscale;
    int BGPrio;
    uint Mosaic;
};

layout(std140) uniform ubSpriteConfig
{
    int uVRAMMask;
    ivec4 uRotscale[32];
    sOAM uOAM[128];
} _90;

uniform highp sampler2D PalTex;
uniform highp usampler2D VRAMTex;

out highp vec4 oColor;
flat in int fSpriteIndex;
in highp vec2 fTexcoord;

int VRAMRead8(int addr)
{
    ivec2 coord = ivec2(addr & 1023, (addr >> 10) & _90.uVRAMMask);
    int val = int(texelFetch(VRAMTex, coord, 0).x);
    return val;
}

highp vec4 GetOBJPalEntry(int pal, int id)
{
    ivec2 coord = ivec2(id, pal);
    highp vec4 col = texelFetch(PalTex, coord, 0);
    highp vec4 _46 = col;
    highp vec3 _48 = _46.xyz * 0.984126985073089599609375;
    col.x = _48.x;
    col.y = _48.y;
    col.z = _48.z;
    col.y += ((col.w * 1.0) / 63.0);
    return col;
}

int VRAMRead16(int addr)
{
    ivec2 coord = ivec2(addr & 1023, (addr >> 10) & _90.uVRAMMask);
    int lo = int(texelFetch(VRAMTex, coord, 0).x);
    int hi = int(texelFetch(VRAMTex, coord + ivec2(1, 0), 0).x);
    return lo | (hi << 8);
}

highp vec4 GetSpritePixel(int sprite, ivec2 coord)
{
    highp vec4 ret;
    if (_90.uOAM[sprite].Type == 0)
    {
        int tileoffset = (((_90.uOAM[sprite].TileOffset + ((coord.x >> 3) * 32)) + ((coord.y >> 3) * _90.uOAM[sprite].TileStride)) + ((coord.x & 7) >> 1)) + ((coord.y & 7) << 2);
        int param = tileoffset;
        int col = VRAMRead8(param);
        if ((coord.x & 1) != 0)
        {
            col = col >> 4;
        }
        else
        {
            col &= 15;
        }
        col += _90.uOAM[sprite].PalOffset;
        int param_1 = 0;
        int param_2 = col;
        ret = GetOBJPalEntry(param_1, param_2);
        ret.w = float(((col & 15) == 0) ? 0 : 1);
    }
    else
    {
        if (_90.uOAM[sprite].Type == 1)
        {
            int tileoffset_1 = (((_90.uOAM[sprite].TileOffset + ((coord.x >> 3) * 64)) + ((coord.y >> 3) * _90.uOAM[sprite].TileStride)) + (coord.x & 7)) + ((coord.y & 7) << 3);
            int param_3 = tileoffset_1;
            int col_1 = VRAMRead8(param_3);
            int param_4 = _90.uOAM[sprite].PalOffset;
            int param_5 = col_1;
            ret = GetOBJPalEntry(param_4, param_5);
            ret.w = float((col_1 == 0) ? 0 : 1);
        }
        else
        {
            int tileoffset_2 = (_90.uOAM[sprite].TileOffset + (coord.x * 2)) + (coord.y * _90.uOAM[sprite].TileStride);
            int param_6 = tileoffset_2;
            int col_2 = VRAMRead16(param_6);
            ret.x = float((col_2 << 1) & 62) / 63.0;
            ret.y = float((col_2 >> 4) & 62) / 63.0;
            ret.z = float((col_2 >> 9) & 62) / 63.0;
            ret.w = float(col_2 >> 15);
        }
    }
    return ret;
}

void main()
{
    int param = fSpriteIndex;
    ivec2 param_1 = ivec2(fTexcoord);
    oColor = GetSpritePixel(param, param_1);
}
)GLSL"},
{0xca6c2a50dc6d042bull, GL_VERTEX_SHADER, R"GLSL(#version 320 es

layout(std140) uniform uConfig
{
    vec2 uScreenSize;
    int uDispCnt;
    vec4 uToonColors[32];
    vec4 uEdgeColors[8];
    vec4 uFogColor;
    float uFogDensity[34];
    int uFogOffset;
    int uFogShift;
} _45;

in ivec3 vPolygonAttr;
in uvec4 vPosition;
in ivec2 vTexcoord;
out vec4 fColor;
in uvec4 vColor;
out vec2 fTexcoord;
flat out ivec3 fPolygonAttr;

void main()
{
    int attr = vPolygonAttr.x;
    int zshift = (attr >> 16) & 31;
    vec2 _53 = ((vec2(vPosition.xy) * 2.0) / _45.uScreenSize) - vec2(1.0);
    vec4 fpos;
    fpos.x = _53.x;
    fpos.y = _53.y;
    fpos.z = (float(vPosition.z << uint(zshift)) / 8388608.0) - 1.0;
    fpos.w = float(vPosition.w) / 65536.0;
    float _79 = fpos.w;
    vec4 _81 = fpos;
    vec3 _83 = _81.xyz * _79;
    fpos.x = _83.x;
    fpos.y = _83.y;
    fpos.z = _83.z;
    int texwidth = vPolygonAttr.z & 65535;
    int texheight = (vPolygonAttr.z >> 16) & 65535;
    vec2 texfactor = vec2(1.0) / (vec2(float(texwidth), float(texheight)) * 16.0);
    vec2 texcoord = vec2(vTexcoord);
    int capyoffset = vPolygonAttr.y >> 16;
    int attrz = 0;
    if (capyoffset != (-1))
    {
        texcoord.y += float(capyoffset);
        if (texwidth == 128)
        {
            attrz = 1;
        }
        else
        {
            attrz = 2;
        }
    }
    fColor = vec4(vColor) / vec4(255.0, 255.0, 255.0, 31.0);
    fTexcoord = texcoord * texfactor;
    fPolygonAttr = ivec3(vPolygonAttr.x, vPolygonAttr.y & 65535, attrz);
    gl_Position = fpos;
}
)GLSL"},
{0xcef51e580bd1241dull, GL_VERTEX_SHADER, R"GLSL(#version 320 es

struct sOAM
{
    ivec2 Position;
    uvec2 Flip;
    ivec2 Size;
    ivec2 BoundSize;
    int OBJMode;
    int Type;
    int PalOffset;
    int TileOffset;
    int TileStride;
    int Rotscale;
    int BGPrio;
    uint Mosaic;
};

layout(std140) uniform ubSpriteConfig
{
    int uVRAMMask;
    ivec4 uRotscale[32];
    sOAM uOAM[128];
} _33;

in int vSpriteIndex;
in ivec2 vPosition;
flat out int fSpriteIndex;
out vec2 fTexcoord;

void main()
{
    ivec2 sprpos = ivec2((vSpriteIndex & 15) * 64, (vSpriteIndex >> 4) * 64);
    ivec2 sprsize = _33.uOAM[vSpriteIndex].Size;
    vec2 vtxpos = vec2(sprpos) + (vec2(vPosition) * vec2(sprsize));
    vec2 fbsize = vec2(1024.0, 512.0);
    gl_Position = vec4(((vtxpos * 2.0) / fbsize) - vec2(1.0), 0.0, 1.0);
    fSpriteIndex = vSpriteIndex;
    fTexcoord = vec2(vPosition) * vec2(sprsize);
}
)GLSL"},
{0xdb1d66ed5d96f874ull, GL_VERTEX_SHADER, R"GLSL(#version 320 es

layout(std140) uniform uConfig
{
    vec2 uScreenSize;
    int uDispCnt;
    vec4 uToonColors[32];
    vec4 uEdgeColors[8];
    vec4 uFogColor;
    float uFogDensity[34];
    int uFogOffset;
    int uFogShift;
} _45;

in ivec3 vPolygonAttr;
in uvec4 vPosition;
out float fZ;
in ivec2 vTexcoord;
out vec4 fColor;
in uvec4 vColor;
out vec2 fTexcoord;
flat out ivec3 fPolygonAttr;

void main()
{
    int attr = vPolygonAttr.x;
    int zshift = (attr >> 16) & 31;
    vec2 _53 = ((vec2(vPosition.xy) * 2.0) / _45.uScreenSize) - vec2(1.0);
    vec4 fpos;
    fpos.x = _53.x;
    fpos.y = _53.y;
    fZ = float(vPosition.z << uint(zshift)) / 16777216.0;
    fpos.z = 0.0;
    fpos.w = float(vPosition.w) / 65536.0;
    float _81 = fpos.w;
    vec4 _83 = fpos;
    vec3 _85 = _83.xyz * _81;
    fpos.x = _85.x;
    fpos.y = _85.y;
    fpos.z = _85.z;
    int texwidth = vPolygonAttr.z & 65535;
    int texheight = (vPolygonAttr.z >> 16) & 65535;
    vec2 texfactor = vec2(1.0) / (vec2(float(texwidth), float(texheight)) * 16.0);
    vec2 texcoord = vec2(vTexcoord);
    int capyoffset = vPolygonAttr.y >> 16;
    int attrz = 0;
    if (capyoffset != (-1))
    {
        texcoord.y += float(capyoffset);
        if (texwidth == 128)
        {
            attrz = 1;
        }
        else
        {
            attrz = 2;
        }
    }
    fColor = vec4(vColor) / vec4(255.0, 255.0, 255.0, 31.0);
    fTexcoord = texcoord * texfactor;
    fPolygonAttr = ivec3(vPolygonAttr.x, vPolygonAttr.y & 65535, attrz);
    gl_Position = fpos;
}
)GLSL"},
{0xddb009d4efc4f2ffull, GL_FRAGMENT_SHADER, R"GLSL(#version 320 es
precision highp float;
precision highp int;

layout(std140) uniform uConfig
{
    highp vec2 uScreenSize;
    int uDispCnt;
    highp vec4 uToonColors[32];
    highp vec4 uEdgeColors[8];
    highp vec4 uFogColor;
    highp float uFogDensity[34];
    int uFogOffset;
    int uFogShift;
} _239;

uniform highp sampler2D DepthBuffer;
uniform highp sampler2D AttrBuffer;

out highp vec4 oColor;

bool isless(highp float a, highp float b)
{
    return a < b;
}

bool isgood(highp vec4 attr, highp float depth, int refPolyID, highp float refDepth)
{
    int polyid = int(attr.x * 63.0);
    bool _48 = polyid != refPolyID;
    bool _56;
    if (_48)
    {
        highp float param = refDepth;
        highp float param_1 = depth;
        _56 = isless(param, param_1);
    }
    else
    {
        _56 = _48;
    }
    if (_56)
    {
        return true;
    }
    return false;
}

void main()
{
    ivec2 coord = ivec2(gl_FragCoord.xy);
    int scale = 1;
    highp vec4 ret = vec4(0.0);
    highp vec4 depth = texelFetch(DepthBuffer, coord, 0);
    highp vec4 attr = texelFetch(AttrBuffer, coord, 0);
    int polyid = int(attr.x * 63.0);
    if (attr.y != 0.0)
    {
        highp vec4 depthU = texelFetch(DepthBuffer, coord + ivec2(0, -scale), 0);
        highp vec4 attrU = texelFetch(AttrBuffer, coord + ivec2(0, -scale), 0);
        highp vec4 depthD = texelFetch(DepthBuffer, coord + ivec2(0, scale), 0);
        highp vec4 attrD = texelFetch(AttrBuffer, coord + ivec2(0, scale), 0);
        highp vec4 depthL = texelFetch(DepthBuffer, coord + ivec2(-scale, 0), 0);
        highp vec4 attrL = texelFetch(AttrBuffer, coord + ivec2(-scale, 0), 0);
        highp vec4 depthR = texelFetch(DepthBuffer, coord + ivec2(scale, 0), 0);
        highp vec4 attrR = texelFetch(AttrBuffer, coord + ivec2(scale, 0), 0);
        highp vec4 param = attrU;
        highp float param_1 = depthU.x;
        int param_2 = polyid;
        highp float param_3 = depth.x;
        bool _183 = isgood(param, param_1, param_2, param_3);
        bool _198;
        if (!_183)
        {
            highp vec4 param_4 = attrD;
            highp float param_5 = depthD.x;
            int param_6 = polyid;
            highp float param_7 = depth.x;
            _198 = isgood(param_4, param_5, param_6, param_7);
        }
        else
        {
            _198 = _183;
        }
        bool _213;
        if (!_198)
        {
            highp vec4 param_8 = attrL;
            highp float param_9 = depthL.x;
            int param_10 = polyid;
            highp float param_11 = depth.x;
            _213 = isgood(param_8, param_9, param_10, param_11);
        }
        else
        {
            _213 = _198;
        }
        bool _228;
        if (!_213)
        {
            highp vec4 param_12 = attrR;
            highp float param_13 = depthR.x;
            int param_14 = polyid;
            highp float param_15 = depth.x;
            _228 = isgood(param_12, param_13, param_14, param_15);
        }
        else
        {
            _228 = _213;
        }
        if (_228)
        {
            ret.x = _239.uEdgeColors[polyid >> 3].xyz.x;
            ret.y = _239.uEdgeColors[polyid >> 3].xyz.y;
            ret.z = _239.uEdgeColors[polyid >> 3].xyz.z;
            if ((_239.uDispCnt & 16) != 0)
            {
                ret.w = 0.5;
            }
            else
            {
                ret.w = 1.0;
            }
        }
    }
    oColor = ret;
}
)GLSL"},
{0xe34e70449c3a140full, GL_FRAGMENT_SHADER, R"GLSL(#version 320 es
precision highp float;
precision highp int;

struct sScanline
{
    ivec2 BGOffset[4];
    ivec4 BGRotscale[2];
    int BackColor;
    uint WinRegs;
    int WinMask;
    ivec4 WinPos;
    uvec4 BGMosaicEnable;
    ivec4 MosaicSize;
};

struct sBGConfig
{
    ivec2 Size;
    int Type;
    int PalOffset;
    int TileOffset;
    int MapOffset;
    uint Clamp;
};

layout(std140) uniform ubScanlineConfig
{
    sScanline uScanline[192];
} _137;

layout(std140) uniform ubBGConfig
{
    int uVRAMMask;
    sBGConfig uBGConfig[4];
} _169;

layout(std140) uniform ubCompositorConfig
{
    ivec4 uBGPrio;
    uint uEnableOBJ;
    uint uEnable3D;
    int uBlendCnt;
    int uBlendEffect;
    ivec3 uBlendCoef;
} _797;

uniform highp sampler2D BGLayerTex[4];
uniform highp sampler2DArray Capture128Tex;
uniform highp sampler2DArray Capture256Tex;
uniform highp isampler2D MosaicTex;
uniform highp sampler2DArray OBJLayerTex;
uniform int uScaleFactor;

in highp vec4 fTexcoord;
out highp vec4 oColor;
int MosaicX;

ivec3 ConvertColor(int col)
{
    ivec3 ret;
    ret.x = (col & 31) << 1;
    ret.y = ((col & 992) >> 4) | (col >> 15);
    ret.z = (col & 31744) >> 9;
    return ret;
}

highp vec4 BG0Fetch(highp vec2 coord)
{
    return texture(BGLayerTex[0], coord);
}

highp vec4 BG0CalcAndFetch(highp vec2 coord, int line)
{
    ivec2 bgoffset = _137.uScanline[line].BGOffset[0];
    highp vec2 bgpos = vec2(bgoffset) + coord;
    if (_137.uScanline[line].BGMosaicEnable.x != 0u)
    {
        bgpos = floor(bgpos) - vec2(float(MosaicX), 0.0);
    }
    highp vec2 param = bgpos / vec2(_169.uBGConfig[0].Size);
    return BG0Fetch(param);
}

highp vec4 BG1Fetch(highp vec2 coord)
{
    return texture(BGLayerTex[1], coord);
}

highp vec4 BG1CalcAndFetch(highp vec2 coord, int line)
{
    ivec2 bgoffset = _137.uScanline[line].BGOffset[1];
    highp vec2 bgpos = vec2(bgoffset) + coord;
    if (_137.uScanline[line].BGMosaicEnable.y != 0u)
    {
        bgpos = floor(bgpos) - vec2(float(MosaicX), 0.0);
    }
    highp vec2 param = bgpos / vec2(_169.uBGConfig[1].Size);
    return BG1Fetch(param);
}

highp vec4 BG2Fetch(highp vec2 coord)
{
    return texture(BGLayerTex[2], coord);
}

highp vec4 BG2CalcAndFetch(highp vec2 coord, int line)
{
    ivec2 bgoffset = _137.uScanline[line].BGOffset[2];
    highp vec2 bgpos;
    if (_169.uBGConfig[2].Type >= 2)
    {
        bgpos = vec2(bgoffset) / vec2(256.0);
        highp vec4 rotscale = vec4(_137.uScanline[line].BGRotscale[0]) / vec4(256.0);
        highp mat2 rsmatrix = mat2(vec2(rotscale.xy), vec2(rotscale.zw));
        bgpos += (coord * rsmatrix);
    }
    else
    {
        bgpos = vec2(bgoffset) + coord;
    }
    if (_137.uScanline[line].BGMosaicEnable.z != 0u)
    {
        bgpos = floor(bgpos) - vec2(float(MosaicX), 0.0);
    }
    if (_169.uBGConfig[2].Type >= 7)
    {
        bgpos.y += float(_169.uBGConfig[2].MapOffset);
        highp vec3 capcoord = vec3(bgpos / vec2(_169.uBGConfig[2].Size), float(_169.uBGConfig[2].TileOffset));
        if (_169.uBGConfig[2].Clamp != 0u)
        {
            bool _308 = any(lessThan(capcoord.xy, vec2(0.0)));
            bool _317;
            if (!_308)
            {
                _317 = any(greaterThanEqual(capcoord.xy, vec2(1.0)));
            }
            else
            {
                _317 = _308;
            }
            if (_317)
            {
                return vec4(0.0);
            }
        }
        if (_169.uBGConfig[2].Type == 7)
        {
            return texture(Capture128Tex, capcoord);
        }
        else
        {
            return texture(Capture256Tex, capcoord);
        }
    }
    highp vec2 param = bgpos / vec2(_169.uBGConfig[2].Size);
    return BG2Fetch(param);
}

highp vec4 BG3Fetch(highp vec2 coord)
{
    return texture(BGLayerTex[3], coord);
}

highp vec4 BG3CalcAndFetch(highp vec2 coord, int line)
{
    ivec2 bgoffset = _137.uScanline[line].BGOffset[3];
    highp vec2 bgpos;
    if (_169.uBGConfig[3].Type >= 2)
    {
        bgpos = vec2(bgoffset) / vec2(256.0);
        highp vec4 rotscale = vec4(_137.uScanline[line].BGRotscale[1]) / vec4(256.0);
        highp mat2 rsmatrix = mat2(vec2(rotscale.xy), vec2(rotscale.zw));
        bgpos += (coord * rsmatrix);
    }
    else
    {
        bgpos = vec2(bgoffset) + coord;
    }
    if (_137.uScanline[line].BGMosaicEnable.w != 0u)
    {
        bgpos = floor(bgpos) - vec2(float(MosaicX), 0.0);
    }
    if (_169.uBGConfig[3].Type >= 7)
    {
        bgpos.y += float(_169.uBGConfig[3].MapOffset);
        highp vec3 capcoord = vec3(bgpos / vec2(_169.uBGConfig[3].Size), float(_169.uBGConfig[3].TileOffset));
        if (_169.uBGConfig[3].Clamp != 0u)
        {
            bool _438 = any(lessThan(capcoord.xy, vec2(0.0)));
            bool _446;
            if (!_438)
            {
                _446 = any(greaterThanEqual(capcoord.xy, vec2(1.0)));
            }
            else
            {
                _446 = _438;
            }
            if (_446)
            {
                return vec4(0.0);
            }
        }
        if (_169.uBGConfig[3].Type == 7)
        {
            return texture(Capture128Tex, capcoord);
        }
        else
        {
            return texture(Capture256Tex, capcoord);
        }
    }
    highp vec2 param = bgpos / vec2(_169.uBGConfig[3].Size);
    return BG3Fetch(param);
}

void CalcSpriteMosaic(ivec2 coord, inout ivec4 objflags, inout highp vec4 objcolor)
{
    for (int i = 0; i < 16; i++)
    {
        ivec2 curpos = ivec2((coord.x - 15) + i, coord.y);
        if (curpos.x < 0)
        {
            objflags = ivec4(0);
            objcolor = vec4(0.0);
        }
        else
        {
            int mosx = texelFetch(MosaicTex, ivec2(curpos.x, _137.uScanline[curpos.y].MosaicSize.z), 0).x;
            highp vec4 color = texelFetch(OBJLayerTex, ivec3(curpos * ivec2(uScaleFactor), 0), 0);
            ivec4 flags = ivec4(texelFetch(OBJLayerTex, ivec3(curpos * ivec2(uScaleFactor), 1), 0) * 255.0);
            bool latch = false;
            if (mosx == 0)
            {
                latch = true;
            }
            else
            {
                if (flags.y == 0)
                {
                    latch = true;
                }
                else
                {
                    if (objflags.y == 0)
                    {
                        latch = true;
                    }
                    else
                    {
                        if (flags.w < objflags.w)
                        {
                            latch = true;
                        }
                    }
                }
            }
            if (latch)
            {
                objflags = flags;
                objcolor = color;
            }
        }
    }
}

highp vec4 CompositeLayers()
{
    ivec2 coord = ivec2(fTexcoord.zw);
    highp vec2 bgcoord = vec2(fTexcoord.x, fract(fTexcoord.y));
    int xpos = int(fTexcoord.x);
    int line = int(fTexcoord.y);
    if (_137.uScanline[line].MosaicSize.x > 0)
    {
        MosaicX = texelFetch(MosaicTex, ivec2(int(bgcoord.x), _137.uScanline[line].MosaicSize.x), 0).x;
    }
    int param = _137.uScanline[line].BackColor;
    ivec4 col1 = ivec4(ConvertColor(param), 32);
    int mask1 = 32;
    ivec4 col2 = ivec4(0);
    int mask2 = 0;
    bool specialcase = false;
    highp vec2 param_1 = bgcoord;
    int param_2 = line;
    highp vec4 layercol[6];
    layercol[0] = BG0CalcAndFetch(param_1, param_2);
    highp vec2 param_3 = bgcoord;
    int param_4 = line;
    layercol[1] = BG1CalcAndFetch(param_3, param_4);
    highp vec2 param_5 = bgcoord;
    int param_6 = line;
    layercol[2] = BG2CalcAndFetch(param_5, param_6);
    highp vec2 param_7 = bgcoord;
    int param_8 = line;
    layercol[3] = BG3CalcAndFetch(param_7, param_8);
    ivec4 objflags;
    if (_137.uScanline[line].MosaicSize.z > 0)
    {
        ivec2 param_9 = ivec2(fTexcoord.xy);
        ivec4 param_10;
        highp vec4 param_11;
        CalcSpriteMosaic(param_9, param_10, param_11);
        objflags = param_10;
        layercol[4] = param_11;
    }
    else
    {
        layercol[4] = texelFetch(OBJLayerTex, ivec3(coord, 0), 0);
        layercol[5] = texelFetch(OBJLayerTex, ivec3(coord, 1), 0);
        objflags = ivec4(layercol[5] * 255.0);
    }
    int winmask = _137.uScanline[line].WinMask;
    bool inside_win0;
    if (xpos < _137.uScanline[line].WinPos.x)
    {
        inside_win0 = (winmask & 1) != 0;
    }
    else
    {
        if (xpos < _137.uScanline[line].WinPos.y)
        {
            inside_win0 = (winmask & 2) != 0;
        }
        else
        {
            inside_win0 = (winmask & 4) != 0;
        }
    }
    bool inside_win1;
    if (xpos < _137.uScanline[line].WinPos.z)
    {
        inside_win1 = (winmask & 8) != 0;
    }
    else
    {
        if (xpos < _137.uScanline[line].WinPos.w)
        {
            inside_win1 = (winmask & 16) != 0;
        }
        else
        {
            inside_win1 = (winmask & 32) != 0;
        }
    }
    uint winregs = _137.uScanline[line].WinRegs;
    uint winsel = winregs;
    if (objflags.z > 0)
    {
        winsel = winregs >> uint(8);
    }
    if (inside_win1)
    {
        winsel = winregs >> uint(16);
    }
    if (inside_win0)
    {
        winsel = winregs >> uint(24);
    }
    for (int prio = 3; prio >= 0; prio--)
    {
        for (int bg = 3; bg >= 0; bg--)
        {
            bool _802 = _797.uBGPrio[bg] == prio;
            bool _809;
            if (_802)
            {
                _809 = layercol[bg].w > 0.0;
            }
            else
            {
                _809 = _802;
            }
            bool _817;
            if (_809)
            {
                _817 = (winsel & (1u << uint(bg))) != 0u;
            }
            else
            {
                _817 = _809;
            }
            if (_817)
            {
                col2 = col1;
                mask2 = mask1 << 8;
                col1 = ivec4(layercol[bg] * 255.0) >> ivec4(2, 2, 2, 3);
                mask1 = 1 << bg;
                specialcase = (bg == 0) && (_797.uEnable3D != 0u);
            }
        }
        bool _842 = _797.uEnableOBJ != 0u;
        bool _849;
        if (_842)
        {
            _849 = objflags.w == prio;
        }
        else
        {
            _849 = _842;
        }
        bool _855;
        if (_849)
        {
            _855 = layercol[4].w > 0.0;
        }
        else
        {
            _855 = _849;
        }
        bool _862;
        if (_855)
        {
            _862 = (winsel & 16u) != 0u;
        }
        else
        {
            _862 = _855;
        }
        if (_862)
        {
            col2 = col1;
            mask2 = mask1 << 8;
            col1 = ivec4(layercol[4] * 255.0) >> ivec4(2, 2, 2, 3);
            mask1 = 16;
            specialcase = objflags.x != 0;
        }
    }
    int effect = 0;
    int evy = _797.uBlendCoef.z;
    bool _890;
    if (specialcase)
    {
        _890 = (_797.uBlendCnt & mask2) != 0;
    }
    else
    {
        _890 = specialcase;
    }
    int eva;
    int evb;
    if (_890)
    {
        if (mask1 == 1)
        {
            effect = 4;
            eva = (col1.w & 31) + 1;
            evb = 32 - eva;
        }
        else
        {
            if (objflags.x == 1)
            {
                effect = 1;
                eva = _797.uBlendCoef.x;
                evb = _797.uBlendCoef.y;
            }
            else
            {
                effect = 1;
                eva = col1.w;
                evb = 16 - eva;
            }
        }
    }
    else
    {
        bool _925 = (_797.uBlendCnt & mask1) != 0;
        bool _932;
        if (_925)
        {
            _932 = (winsel & 32u) != 0u;
        }
        else
        {
            _932 = _925;
        }
        if (_932)
        {
            effect = _797.uBlendEffect;
            if (effect == 1)
            {
                if ((_797.uBlendCnt & mask2) != 0)
                {
                    eva = _797.uBlendCoef.x;
                    evb = _797.uBlendCoef.y;
                }
                else
                {
                    effect = 0;
                }
            }
        }
    }
    if (effect == 1)
    {
        col1 = (((col1 * ivec4(eva)) + (col2 * ivec4(evb))) + ivec4(8)) >> ivec4(4);
        col1 = min(col1, ivec4(63));
    }
    else
    {
        if (effect == 2)
        {
            col1 += ((((ivec4(63) - col1) * ivec4(evy)) + ivec4(8)) >> ivec4(4));
        }
        else
        {
            if (effect == 3)
            {
                col1 -= (((col1 * ivec4(evy)) + ivec4(7)) >> ivec4(4));
            }
            else
            {
                if (effect == 4)
                {
                    col1 = (((col1 * ivec4(eva)) + (col2 * ivec4(evb))) + ivec4(16)) >> ivec4(5);
                }
            }
        }
    }
    return vec4(vec3(col1.xyz << ivec3(2)) / vec3(255.0), 1.0);
}

void main()
{
    MosaicX = 0;
    highp vec4 _1039 = CompositeLayers();
    oColor = _1039;
}
)GLSL"},
{0xe5e18ad3b009b5b4ull, GL_FRAGMENT_SHADER, R"GLSL(#version 320 es
precision highp float;
precision highp int;

layout(std140) uniform uConfig
{
    highp vec2 uScreenSize;
    int uDispCnt;
    highp vec4 uToonColors[32];
    highp vec4 uEdgeColors[8];
    highp vec4 uFogColor;
    highp float uFogDensity[34];
    int uFogOffset;
    int uFogShift;
} _31;

uniform highp sampler2D DepthBuffer;
uniform highp sampler2D AttrBuffer;

out highp vec4 oColor;

highp vec4 CalculateFog(highp float depth)
{
    int idepth = int(depth * 16777216.0);
    int densityid;
    int densityfrac;
    if (idepth < _31.uFogOffset)
    {
        densityid = 0;
        densityfrac = 0;
    }
    else
    {
        uint udepth = uint(idepth);
        udepth -= uint(_31.uFogOffset);
        udepth = (udepth >> uint(2)) << uint(_31.uFogShift);
        densityid = int(udepth >> uint(17));
        if (densityid >= 32)
        {
            densityid = 32;
            densityfrac = 0;
        }
        else
        {
            densityfrac = int(udepth & 131071u);
        }
    }
    highp float density = mix(_31.uFogDensity[densityid], _31.uFogDensity[densityid + 1], float(densityfrac) / 131072.0);
    return vec4(density);
}

void main()
{
    ivec2 coord = ivec2(gl_FragCoord.xy);
    highp vec4 ret = vec4(0.0);
    highp vec4 depth = texelFetch(DepthBuffer, coord, 0);
    highp vec4 attr = texelFetch(AttrBuffer, coord, 0);
    if (attr.z != 0.0)
    {
        highp float param = depth.x;
        ret = CalculateFog(param);
    }
    oColor = ret;
}
)GLSL"},
{0xeb58f2f6db72f1cbull, GL_FRAGMENT_SHADER, R"GLSL(#version 320 es
precision highp float;
precision highp int;

layout(std140) uniform uConfig
{
    highp vec2 uScreenSize;
    uint u3DScale;
    uint uFilterMode;
    highp vec4 cursorPos;
    uint cursorVisible;
} _32;

uniform highp sampler2DArray ScreenTex;

in highp vec3 fTexcoord;
out highp vec4 oColor;

void main()
{
    highp vec4 pixel = texture(ScreenTex, fTexcoord);
    highp vec2 fragPos = vec2(gl_FragCoord.x, _32.uScreenSize.y - gl_FragCoord.y);
    bool _48 = _32.cursorVisible != 0u;
    bool _58;
    if (_48)
    {
        _58 = _32.cursorPos.x <= fragPos.x;
    }
    else
    {
        _58 = _48;
    }
    bool _66;
    if (_58)
    {
        _66 = _32.cursorPos.y <= fragPos.y;
    }
    else
    {
        _66 = _58;
    }
    bool _75;
    if (_66)
    {
        _75 = _32.cursorPos.z >= fragPos.x;
    }
    else
    {
        _75 = _66;
    }
    bool _84;
    if (_75)
    {
        _84 = _32.cursorPos.w >= fragPos.y;
    }
    else
    {
        _84 = _75;
    }
    if (_84)
    {
        pixel = vec4(1.0 - pixel.x, 1.0 - pixel.y, 1.0 - pixel.z, pixel.w);
    }
    oColor = vec4(pixel.xyz, 1.0);
}
)GLSL"},
{0xeb6f5bae925ed348ull, GL_FRAGMENT_SHADER, R"GLSL(#version 320 es
precision highp float;
precision highp int;

uniform uvec4 uColor;
uniform uint uOpaquePolyID;
uniform uint uFogFlag;

out highp vec4 oColor;
out highp vec4 oAttr;

void main()
{
    oColor = vec4(uColor) / vec4(31.0);
    oAttr.x = float(uOpaquePolyID) / 63.0;
    oAttr.y = 0.0;
    oAttr.z = float(uFogFlag);
    oAttr.w = 1.0;
}
)GLSL"},
{0xf03eebc0ca90b8f0ull, GL_FRAGMENT_SHADER, R"GLSL(#version 320 es
precision highp float;
precision highp int;

uniform highp sampler2DArray InputTex;
uniform int uInputLayer;

in highp vec2 fTexcoord;
out highp vec4 oColor;

void main()
{
    ivec4 col = ivec4(texture(InputTex, vec3(fTexcoord, float(uInputLayer))) * 255.0);
    highp vec3 _44 = vec3(col.xyz >> ivec3(3)) / vec3(31.0);
    oColor.x = _44.x;
    oColor.y = _44.y;
    oColor.z = _44.z;
    oColor.w = float(int(col.w > 0));
}
)GLSL"},
