//<script>
/**
 * V50-LED · UFI-TOOLS 真机 LED 灯效控制台
 * ------------------------------------------------------------------
 * 版本: 3.1.1
 * 适配: 中兴 V50 + UFI-TOOLS v4.x（需开启高级功能 / root shell 方可接管真机 LED）
 *
 * 功能:
 *   1. 自定义 LED 灯的状态：颜色、亮度、常亮 / 呼吸 / 闪烁 / 跑马灯 / 流水灯 /
 *      彩虹流光 / 警灯 / 流星（按 V50 硬件灯板固定 6 颗 LED 渲染）
 *   2. 自定义 LED 展示内容：实时网速、信号质量、时间进度、温度进度等数据进度条，
 *      进度渐变色、未填充底色均可自定义
 *   3. 真机 LED 逐颗独立驱动（v2.1.1）：经 /api/root_shell 直接访问 AW9523B
 *      (I2C bus 3, addr 0x5b) 的 16 路独立调光寄存器 0x20–0x2F，
 *      按真机逐通道实测的通道↔灯珠↔颜色表映射 6 颗 LED（6 白 + 5 红 + 5 蓝），
 *      跑马灯 / 流水灯 / 进度条逐颗独立亮灭且颜色与实物一致；
 *      支持自定义通道映射；接管前保存寄存器与 sysfs，释放时恢复；
 *      同时保留 v2.0.0 的 /sys/class/leds 分组驱动作为兼容回退
 *   4. 逐颗独立控制（v3.1.0）：点击预览灯带（或悬浮灯带）上的任意一颗 LED，
 *      弹出 HSV 圆形色盘 + R/G/B 数值输入框 + 亮度条/数值输入框 + 开关；
 *      修改任意一颗自动进入「逐颗自定义」灯效；公开 API V50LED.setLed / setLeds 可编程逐颗控制
 *   5. 第 5 颗 LED 屏蔽：L5 只有 1 路白色芯片（CH8），目标颜色非白色时自动屏蔽
 *      （预览与真机 CH8 同步熄灭），避免非白色灯效串色；可在控制台关闭该开关
 *   6. 温控灯效（v3.1.0）：定时读取设备温度（/api/baseDeviceInfo → 设备接口 →
 *      root shell 热区），设备温度变化时 LED 颜色随之改变：≤低温阈值显示低温色
 *      （默认白）、低温~高温之间显示中温色（默认蓝）、>高温阈值显示高温色（默认红），
 *      可开启闪烁与调节阈值 / 颜色 / 闪烁间隔；新增「温控」灯效与温度进度条
 *   7. 悬浮灯条（可拖动、记忆位置）+ 控制面板 + 设备物理指示灯开关
 *   8. LED 总开关：悬浮灯条 / 「扩展」面板 / 控制台三处快捷开关灯带（状态持久化）
 *
 * 双模式兼容:
 *   - 单独安装（仅 UFI-TOOLS）：自动把入口按钮追加到原生「功能列表」，悬浮灯条直接可用
 *   - 配合 UTools-Beautifier（Web重构）：入口按钮自动归入「扩展工具箱」，并在「扩展」
 *     分组内新增可收起 / 展开的「V50-LED 灯带」面板（实时预览 + 常用调节），
 *     不修改 Beautifier 首页；面板与悬浮窗自动跟随日间 / 夜间主题；与插件安装先后顺序无关
 *   - 本插件始终是独立插件文件，手动粘贴安装即可，不内嵌进 UTools-Beautifier
 *
 * 安装: UFI-TOOLS 页面 → 插件功能 → 添加插件（新建空文本插件）→ 粘贴本文件全部内容 → 保存 → 刷新页面
 */
(() => {
  'use strict';

  // ============================================================
  // 0. 常量 / 防重复挂载
  // ============================================================
  const VERSION = '3.1.1';
  const CONFIG_KEY = 'v50led_config_v1';
  const STYLE_ID = 'v50led-style';
  const WIDGET_ID = 'v50led-widget';
  const MODAL_ID = 'v50led-modal';
  const MAIN_BTN_ID = 'v50led_main_btn';
  const EXT_PANEL_ID = 'v50led-ext-panel';
  const PORTAL_ID = 'v50led-portal';
  // 设备端常驻守护脚本（base64）：浏览器关闭后由它继续驱动真机 LED
  const DAEMON_B64 = 'IyEvc3lzdGVtL2Jpbi9zaAojIFY1MC1MRUQg6K6+5aSH56uv5bi46am75a6I5oqkIHYzLjEuMQojIOS8mOWMlueCue+8mgojICAgLSDmr4/luKflj6ogZm9yayAyIOasoe+8iGkyY3NldCArIHNsZWVw77yJ77ybZW5hYmxlZCAvIGhlYXJ0YmVhdCAvIGZyYW1lcy52ZXIg5Z2H55SoIHJlYWQg5YaF5bu66K+75Y+W77yM5LiN5YaNIGNhdC9kYXRlL3N0YXQKIyAgIC0g54Gv5pWI5bin55u05o6l5a2YIDB4Tk4g5Y2B5YWt6L+b5Yi277yMd3JpdGVfZnJhbWUg5LiN5YaN6YCQ6LevIHByaW50Zi9ldmFsCiMgICAtIOe7neWvueaIquatouaXtumXtO+8iHVwdGltZSBtc++8ieiKguaLjSArIOaJo+mZpCBzbGVlcCDov5vnqIvlvIDplIDvvIzlubPlnYfluKfpl7TpmpQgPT0gRlJBTUVfTVPvvIzkuI3lho3otorot5HotormhaIKIyAgIC0g5b+D6Lez5oyJ44CM5YaF5a655Y+Y5YyW44CN5Yik5rS777yI5LiN5L6d6LWWIGRhdGXvvInvvIzlhoXlrrnkuLogMCDmiJbotoXov4cgQUxJVkVfTVMg5pyq5Y+Y5YyW5Y2z5o6l566hCiMgICAtIOWQjOW4p+WOu+mHje+8muebruagh+W4p+S4juS4iuS4gOW4p+ebuOWQjOWImeS4jeWGmSBJMkPvvIjluLjkuq4gLyDmuKnmjqfkuI3lj5joibLml7bpm7YgSTJDIOa1gemHj++8iQpEPS9kYXRhL2xvY2FsL3RtcAplY2hvICQkID4gJEQvdjUwbGVkX2RhZW1vbi5waWQgMj4vZGV2L251bGwKSTJDPS9zeXN0ZW0vYmluL2kyY3NldApBTElWRV9NUz0yMDAwCgpub3dfbXMoKSB7CiAgb2lmcz0kSUZTCiAgSUZTPScuICcKICByZWFkIHVwX3MgdXBfYyBfIDwgL3Byb2MvdXB0aW1lIDI+L2Rldi9udWxsCiAgSUZTPSRvaWZzCiAgaWYgWyAteiAiJHVwX3MiIF07IHRoZW4KICAgIE5PVz0kKChOT1cgKyA1MCkpCiAgZWxzZQogICAgTk9XPSQoKHVwX3MgKiAxMDAwICsgdXBfYyAqIDEwKSkKICBmaQp9CgpzZW5kX2ZyYW1lKCkgewogIFsgLXogIiQxIiBdICYmIHJldHVybgogIGNhc2UgIiQxIiBpbiAqMHgqKSA7OyAqKSByZXR1cm47OyBlc2FjCiAgWyAiJDEiID0gIiRsYXN0X2ZyIiBdICYmIHJldHVybgogIGxhc3RfZnI9IiQxIgogICRJMkMgLWZ5IDMgMHg1YiAweDIwICQxIGkKfQoKc2xlZXBfbXMoKSB7CiAgcz0kKCggJDEgLyAxMDAwICkpCiAgbT0kKCggJDEgJSAxMDAwICkpCiAgaWYgWyAiJG0iIC1sdCAxMCBdOyB0aGVuCiAgICBmPSIwMCRtIgogIGVsaWYgWyAiJG0iIC1sdCAxMDAgXTsgdGhlbgogICAgZj0iMCRtIgogIGVsc2UKICAgIGY9IiRtIgogIGZpCiAgc2xlZXAgIiRzLiRmIgp9CgpsYXN0X3Zlcj0iX19pbml0X18iCmFjdGl2ZT0wCmlkeD0wCnRpY2s9MApjdXJfdGVtcD0tMQpsYXN0X2ZyPSIiCm5leHRfZHVlPTAKTk9XPTAKaGJfbGFzdD0iIgpoYl9zZWVuPTAKCndoaWxlIHRydWU7IGRvCiAgbm93X21zCiAgZW49IiIKICByZWFkIGVuIDwgJEQvdjUwbGVkX2VuYWJsZWQgMj4vZGV2L251bGwKICBpZiBbICIkZW4iICE9ICIxIiBdOyB0aGVuCiAgICBzbGVlcCAwLjI1CiAgICBhY3RpdmU9MAogICAgY29udGludWUKICBmaQogIGhiPSIiCiAgcmVhZCBoYiA8ICREL3Y1MGxlZF9oZWFydGJlYXQgMj4vZGV2L251bGwKICBpZiBbIC1uICIkaGIiIF0gJiYgWyAiJGhiIiAhPSAiMCIgXTsgdGhlbgogICAgaWYgWyAiJGhiIiAhPSAiJGhiX2xhc3QiIF07IHRoZW4KICAgICAgaGJfbGFzdD0iJGhiIgogICAgICBoYl9zZWVuPSROT1cKICAgIGZpCiAgICBpZiBbICQoKE5PVyAtIGhiX3NlZW4pKSAtbGUgJEFMSVZFX01TIF07IHRoZW4KICAgICAgc2xlZXAgMC4xNQogICAgICBhY3RpdmU9MAogICAgICBjb250aW51ZQogICAgZmkKICBmaQogIGZ2ZXI9IiIKICByZWFkIGZ2ZXIgPCAkRC92NTBsZWRfZnJhbWVzLnZlciAyPi9kZXYvbnVsbAogIGlmIFsgIiRhY3RpdmUiID0gIjAiIF0gfHwgWyAiJGZ2ZXIiICE9ICIkbGFzdF92ZXIiIF07IHRoZW4KICAgIC4gJEQvdjUwbGVkX2ZyYW1lcy5zaCAyPi9kZXYvbnVsbAogICAgbGFzdF92ZXI9IiRmdmVyIgogICAgYWN0aXZlPTEKICAgIGlkeD0wCiAgICB0aWNrPTAKICAgIGN1cl90ZW1wPS0xCiAgICBsYXN0X2ZyPSIiCiAgICBuZXh0X2R1ZT0kTk9XCiAgICAkSTJDIC1meSAzIDB4NWIgMHgxMSAweDAxIGIKICAgICRJMkMgLWZ5IDMgMHg1YiAweDEyIDB4MDAgYgogICAgJEkyQyAtZnkgMyAweDViIDB4MTMgMHgwMCBiCiAgZmkKICBpZiBbICIkTU9ERSIgPSAidGVtcCIgXTsgdGhlbgogICAgcGVyaW9kPTEwMAogICAgdGljaz0kKCh0aWNrICsgMSkpCiAgICBpZiBbICQoKHRpY2sgJSA1KSkgLWVxIDEgXSB8fCBbICIkY3VyX3RlbXAiIC1sdCAwIF07IHRoZW4KICAgICAgbXQ9MAogICAgICBmb3IgeiBpbiAvc3lzL2NsYXNzL3RoZXJtYWwvdGhlcm1hbF96b25lKi90ZW1wOyBkbwogICAgICAgIHR2PSIiCiAgICAgICAgcmVhZCB0diA8ICIkeiIgMj4vZGV2L251bGwKICAgICAgICBjYXNlICIkdHYiIGluICcnfCpbITAtOS1dKikgY29udGludWU7OyBlc2FjCiAgICAgICAgaWYgWyAiJHR2IiAtZ3QgIiRtdCIgXTsgdGhlbiBtdD0kdHY7IGZpCiAgICAgIGRvbmUKICAgICAgY3VyX3RlbXA9JG10CiAgICBmaQogICAgaWYgWyAiJGN1cl90ZW1wIiAtbGUgJCgoVEVNUF9MT1cgKiAxMDAwKSkgXTsgdGhlbiBmcj0iJExPVyIKICAgIGVsaWYgWyAiJGN1cl90ZW1wIiAtbGUgJCgoVEVNUF9ISUdIICogMTAwMCkpIF07IHRoZW4gZnI9IiRNSUQiCiAgICBlbHNlIGZyPSIkSElHSCI7IGZpCiAgICBpZiBbICIkVEVNUF9CTElOSyIgPSAiMSIgXSAmJiBbICIke1RFTVBfQkxJTktfTVM6LTUwMH0iIC1ndCAwIF07IHRoZW4KICAgICAgaGFsZj0kKChURU1QX0JMSU5LX01TIC8gMTAwKSkKICAgICAgaWYgWyAiJGhhbGYiIC1sdCAxIF07IHRoZW4gaGFsZj0xOyBmaQogICAgICBpZiBbICQoKCAodGljayAvIGhhbGYpICUgMiApKSAtZXEgMSBdOyB0aGVuIGZyPSIweDAwIDB4MDAgMHgwMCAweDAwIDB4MDAgMHgwMCAweDAwIDB4MDAgMHgwMCAweDAwIDB4MDAgMHgwMCAweDAwIDB4MDAgMHgwMCAweDAwIjsgZmkKICAgIGZpCiAgICBzZW5kX2ZyYW1lICIkZnIiCiAgZWxpZiBbICIkTU9ERSIgPSAiY2xvY2siIF07IHRoZW4KICAgIHBlcmlvZD0xMDAKICAgIGlkeD0kKCggKE5PVyAvIDEwMDApICUgNjAgKSkKICAgIGV2YWwgImZyPVwkRiRpZHgiCiAgICBzZW5kX2ZyYW1lICIkZnIiCiAgZWxzZQogICAgY250PSR7Q09VTlQ6LTF9CiAgICBpZiBbICIkY250IiAtbHQgMSBdOyB0aGVuIGNudD0xOyBmaQogICAgcGVyaW9kPSR7RlJBTUVfTVM6LTEwMH0KICAgIGlmIFsgIiRwZXJpb2QiIC1sdCAyMCBdOyB0aGVuIHBlcmlvZD0yMDsgZmkKICAgIGV2YWwgImZyPVwkRiRpZHgiCiAgICBzZW5kX2ZyYW1lICIkZnIiCiAgICBpZHg9JCgoIChpZHggKyAxKSAlIGNudCApKQogIGZpCiAgbmV4dF9kdWU9JCgobmV4dF9kdWUgKyBwZXJpb2QpKQogIG5vd19tcwogIGlmIFsgJCgoTk9XIC0gbmV4dF9kdWUpKSAtZ3QgIiRwZXJpb2QiIF07IHRoZW4gbmV4dF9kdWU9JE5PVzsgZmkKICB3YWl0PSQoKG5leHRfZHVlIC0gTk9XIC0gNikpCiAgaWYgWyAiJHdhaXQiIC1nZSA4IF07IHRoZW4KICAgIHNsZWVwX21zICIkd2FpdCIKICBmaQpkb25lCg==';
  const BEAUTIFIER_TOOLBOX_ID = 'kn-toolbox-buttons';
  const LED_COUNT = 6; // V50 灯珠小板实物为 6 颗 LED
  const DATA_CMDS = 'realtime_rx_thrpt,realtime_tx_thrpt,network_signalbar,rssi,lte_rsrp,Z5g_rsrp,Nr_snr,Lte_snr,network_type,network_provider,ppp_status,cpu_temp,cpu_temp_list';
  const TAU = Math.PI * 2;

  // 灯效时间基准：与 requestAnimationFrame 时间戳同源（performance.now），前后台切换不跳变
  function nowSec() {
    return ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) / 1000;
  }

  // 热重载：清理旧实例
  if (window.V50LED && typeof window.V50LED.destroy === 'function') {
    try { window.V50LED.destroy(); } catch (e) {}
  }
  [WIDGET_ID, MODAL_ID, STYLE_ID, MAIN_BTN_ID, EXT_PANEL_ID, PORTAL_ID].forEach((id) => {
    const old = document.getElementById(id);
    if (old) old.remove();
  });

  // ============================================================
  // 1. 默认配置 / 选项定义
  // ============================================================
  const DEFAULTS = {
    enabled: true,
    ledOn: true,
    effect: 'flow',
    lastEffect: 'flow',
    color: '#22d3ee',
    color2: '#f472b6',
    brightness: 0.9,
    speed: 1,
    ledCount: LED_COUNT,
    content: 'effect',
    maskL5: true,       // 第 5 颗 LED 只有白色通道（CH8）：目标颜色非白色时自动屏蔽
    leds: [
      { on: true, color: '#ffffff', bright: 100 },
      { on: true, color: '#ffffff', bright: 100 },
      { on: true, color: '#ffffff', bright: 100 },
      { on: true, color: '#ffffff', bright: 100 },
      { on: true, color: '#ffffff', bright: 100 },
      { on: true, color: '#ffffff', bright: 100 }
    ],
    tempControl: true,  // 温控灯效：设备温度变化时 LED 颜色随之改变
    tempLow: 50,        // 低温阈值（≤ 显示低温色，默认白）
    tempHigh: 70,       // 高温阈值（> 显示高温色，默认红；中间显示中温色，默认蓝）
    tempColorLow: '#ffffff',  // 低温色
    tempColorMid: '#3b82f6',  // 中温色
    tempColorHigh: '#ef4444', // 高温色
    tempBlink: true,    // 温控灯闪烁
    tempBlinkSec: 0.5,  // 闪烁半周期（秒）
    tempPollSec: 5,     // 温度采样间隔（秒）
    tempMaxRange: 80,   // 温度进度条满格温度（℃）
    speedSource: 'rx',
    speedMax: 100,
    signalSource: 'auto',
    progressColor: '#22d3ee',
    progressColor2: '#6366f1',
    trackColor: '#1e293b',
    panelCollapsed: false,
    hwLed: true,
    hwBackend: 'i2c',   // 'i2c'（AW9523B 逐通道，默认）| 'sysfs'（v2.0.0 兼容）
    hwDimMax: 220,      // AW9523B DIM 上限（0-255）
    hwMapVersion: 4,    // 映射版本：4 = L5 仅白色通道（CH8），非白色时屏蔽
    hwChannelMap: [[0, 1, 2], [3, 12, 13], [4, 14, 15], [5, 6, 7], [8], [9, 10, 11]],
    widget: { x: null, y: null, size: 'md', showLabel: true, opacity: 1 }
  };

  // AW9523B 常量（I2C bus 3, 0x5b, 16 路 DIM 寄存器 0x20–0x2F）
  const AW_I2C_BUS = 3;
  const AW_I2C_ADDR = '0x5b';
  const AW_REG_CHIPID = '0x10';
  const AW_REG_MODE0 = '0x12';
  const AW_REG_MODE1 = '0x13';
  const AW_DIM_FIRST = 0x20;
  const AW_DIM_COUNT = 16;
  // 真机逐通道点灯实测颜色（2026-12-29）：白 6 路、红 5 路、蓝 5 路，无绿色芯片
  // 白: 0,3,5,8,9,14   红: 2,4,7,11,13   蓝: 1,6,10,12,15
  const AW_CH_COLOR = ['w', 'b', 'r', 'w', 'r', 'w', 'b', 'r', 'w', 'w', 'b', 'r', 'b', 'r', 'w', 'b'];
  // 6 颗灯珠从左到右的真实通道分组（每组按通道号升序）
  // 真机实测映射（v3.1.0 确认）：L5 只有白色通道 CH8，非白色时屏蔽；L6 白=9 蓝=10 红=11
  const HW_MAP_REAL = [[0, 1, 2], [3, 12, 13], [4, 14, 15], [5, 6, 7], [8], [9, 10, 11]];
  const HW_MAP_SINGLE = [[0], [3], [14], [5], [8], [9]];

  const EFFECTS = [
    { id: 'solid', name: '常亮', desc: '全部灯珠常亮' },
    { id: 'breath', name: '呼吸', desc: '明暗缓慢起伏' },
    { id: 'blink', name: '闪烁', desc: '规律明灭闪烁' },
    { id: 'marquee', name: '跑马灯', desc: '整段灯珠循环追逐' },
    { id: 'flow', name: '流水灯', desc: '单点流光带拖尾' },
    { id: 'rainbow', name: '彩虹流光', desc: '七彩渐变流动' },
    { id: 'police', name: '警灯', desc: '左右双色交替爆闪' },
    { id: 'meteor', name: '流星', desc: '流星拖尾加星点闪烁' },
    { id: 'manual', name: '逐颗自定义', desc: '6 颗灯珠各自独立颜色 / 亮度 / 开关' },
    { id: 'temp', name: '温控', desc: '随设备温度变色：白 / 蓝 / 红（可调）' },
    { id: 'off', name: '关闭', desc: '灯带熄灭' }
  ];

  const CONTENTS = [
    { id: 'effect', name: '纯灯效', desc: '按所选灯效模式显示' },
    { id: 'speed', name: '网速进度条', desc: '实时下行 / 上行速率' },
    { id: 'signal', name: '信号质量', desc: 'RSRP / SINR / 信号格' },
    { id: 'clock', name: '时间进度', desc: '一分钟走完一格' },
    { id: 'temp', name: '温度进度条', desc: '设备 CPU 温度（与温控联动）' }
  ];

  const COLOR_PRESETS = ['#22d3ee', '#3b82f6', '#8b5cf6', '#ec4899', '#ef4444', '#f97316', '#f59e0b', '#22c55e', '#f8fafc'];
  const TRACK_PRESETS = ['#1e293b', '#334155', '#475569', '#1e3a5f', '#3b1d3d', '#3f2a12', '#0f2e1e'];
  const SPEED_PRESETS = [10, 50, 100, 300, 500, 1000];
  const POWER_SVG = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 2.5v8.5"/><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/></svg>';

  // ============================================================
  // 2. 小工具
  // ============================================================
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pad2 = (n) => String(n).padStart(2, '0');
  const toNum = (v) => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  const deepClone = (obj) => JSON.parse(JSON.stringify(obj));
  const safeHex = (v, fallback) => (/^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v).toLowerCase() : fallback);

  // 逐颗 LED 配置归一化（固定 6 颗）
  function normalizeLeds(list) {
    const out = [];
    for (let i = 0; i < LED_COUNT; i++) {
      const raw = (Array.isArray(list) && list[i] && typeof list[i] === 'object') ? list[i] : {};
      out.push({
        on: raw.on !== false,
        color: safeHex(raw.color, DEFAULTS.leds[i].color),
        bright: clamp(Number(raw.bright), 0, 100) || (raw.bright === 0 ? 0 : 100)
      });
    }
    return out;
  }

  // 判断颜色是否接近白色
  function isNearWhite(c) {
    const arr = Array.isArray(c) ? c : hexToRgb(c);
    const r = Number(arr[0]) || 0, g = Number(arr[1]) || 0, b = Number(arr[2]) || 0;
    const mn = Math.min(r, g, b), mx = Math.max(r, g, b);
    return mn >= 170 && (mx - mn) <= 70;
  }

  // 第 5 颗 LED 只有白色通道（CH8）：目标颜色非白色时屏蔽 L5，避免串色
  function l5NeedsMask(c) {
    return !isNearWhite(c);
  }

  // 温度值归一化：兼容 ℃（45）与毫摄氏度（45000）
  function normalizeTemp(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    let t = n;
    if (Math.abs(t) > 150) t = t / 1000;
    if (!Number.isFinite(t) || t < -40 || t > 150) return null;
    return Math.round(t * 10) / 10;
  }

  // 解析 cpu_temp_list（字符串 JSON 或数组）与 cpu_temp，返回 { temp, zones }
  function parseThermalPayload(obj) {
    if (!obj || typeof obj !== 'object') return null;
    let zones = [];
    let rawList = obj.cpu_temp_list;
    if (typeof rawList === 'string') {
      try { rawList = JSON.parse(rawList); } catch (e) { rawList = null; }
    }
    if (Array.isArray(rawList)) {
      rawList.forEach((z) => {
        if (!z || typeof z !== 'object') return;
        const t = normalizeTemp(z.temp);
        if (t !== null) zones.push({ type: String(z.type || 'sensor'), temp: t });
      });
    }
    let temp = normalizeTemp(obj.cpu_temp);
    if (zones.length) {
      const zMax = Math.max.apply(null, zones.map((z) => z.temp));
      if (temp === null || zMax > temp) temp = zMax;
    }
    if (temp === null) return null;
    return { temp, zones };
  }

  function hexToRgb(hex) {
    const h = safeHex(hex, '#22d3ee');
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  }
  function mixRgb(a, b, t) {
    const k = clamp(t, 0, 1);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  }
  function scaleRgb(c, k) { return [c[0] * k, c[1] * k, c[2] * k]; }
  function rgba(c, a) { return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + clamp(a, 0, 1).toFixed(3) + ')'; }
  function hsvToRgb(h, s, v) {
    const i = Math.floor(h * 6);
    const f = h * 6 - i;
    const p = v * (1 - s);
    const q = v * (1 - f * s);
    const t = v * (1 - (1 - f) * s);
    let r, g, b;
    switch (i % 6) {
      case 0: r = v; g = t; b = p; break;
      case 1: r = q; g = v; b = p; break;
      case 2: r = p; g = v; b = t; break;
      case 3: r = p; g = q; b = v; break;
      case 4: r = t; g = p; b = v; break;
      default: r = v; g = p; b = q; break;
    }
    return [r * 255, g * 255, b * 255];
  }
  function hash01(x) {
    const s = Math.sin(x * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  }
  function fmtRate(bytesPerSec) {
    const v = Number(bytesPerSec) || 0;
    if (v <= 0) return '0 B/s';
    if (v >= 1048576) return (v / 1048576).toFixed(1) + ' MB/s';
    if (v >= 1024) return Math.round(v / 1024) + ' KB/s';
    return Math.round(v) + ' B/s';
  }
  function effectName(id) {
    const hit = EFFECTS.find((e) => e.id === id);
    return hit ? hit.name : '常亮';
  }
  function contentName(id) {
    const hit = CONTENTS.find((c) => c.id === id);
    return hit ? hit.name : '纯灯效';
  }
  function toast(msg, color) {
    try {
      if (typeof createToast === 'function') { createToast(msg, color || 'green'); return; }
    } catch (e) {}
    console.log('[V50LED]', msg);
  }

  // ============================================================
  // 3. 配置读写
  // ============================================================
  function loadConfig() {
    const base = deepClone(DEFAULTS);
    try {
      const saved = JSON.parse(localStorage.getItem(CONFIG_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        Object.keys(DEFAULTS).forEach((k) => {
          if (k === 'widget') return;
          if (saved[k] !== undefined) base[k] = saved[k];
        });
        if (saved.widget && typeof saved.widget === 'object') {
          Object.keys(DEFAULTS.widget).forEach((k) => {
            if (saved.widget[k] !== undefined) base.widget[k] = saved.widget[k];
          });
        }
        // 旧版本映射（设备树推测 / L5 共用红）统一迁移到 L5 仅白色 CH8 映射
        if (Number(saved.hwMapVersion || 1) < 4) {
          base.hwMapVersion = 4;
          base.hwChannelMap = deepClone(DEFAULTS.hwChannelMap);
        }
      }
    } catch (e) {}
    return base;
  }

  const cfg = loadConfig();
  // V50 灯板固定 6 颗 LED：忽略旧配置中的灯珠数量
  cfg.ledCount = LED_COUNT;
  // 兼容旧配置：补齐 LED 开关状态 / 最近点亮灯效
  cfg.ledOn = cfg.ledOn !== false;
  if (!EFFECTS.some((e) => e.id === cfg.lastEffect && e.id !== 'off')) cfg.lastEffect = 'flow';
  cfg.hwBackend = cfg.hwBackend === 'sysfs' ? 'sysfs' : 'i2c';
  cfg.hwDimMax = clamp(Number(cfg.hwDimMax) || DEFAULTS.hwDimMax, 16, 255);
  cfg.hwChannelMap = normalizeHwChannelMap(cfg.hwChannelMap);
  // v2.2.0+：逐颗控制 / L5 非白色屏蔽 / 温控灯效参数归一化
  cfg.leds = normalizeLeds(cfg.leds);
  cfg.maskL5 = cfg.maskL5 !== false;
  cfg.tempControl = cfg.tempControl !== false;
  cfg.tempLow = clamp(Number(cfg.tempLow) || DEFAULTS.tempLow, 20, 90);
  cfg.tempHigh = clamp(Number(cfg.tempHigh) || DEFAULTS.tempHigh, cfg.tempLow + 1, 110);
  cfg.tempColorLow = safeHex(cfg.tempColorLow, DEFAULTS.tempColorLow);
  cfg.tempColorMid = safeHex(cfg.tempColorMid, DEFAULTS.tempColorMid);
  cfg.tempColorHigh = safeHex(cfg.tempColorHigh, DEFAULTS.tempColorHigh);
  cfg.tempBlink = cfg.tempBlink !== false;
  cfg.tempBlinkSec = clamp(Number(cfg.tempBlinkSec) || DEFAULTS.tempBlinkSec, 0.15, 3);
  cfg.tempPollSec = clamp(Number(cfg.tempPollSec) || DEFAULTS.tempPollSec, 2, 60);
  cfg.tempMaxRange = clamp(Number(cfg.tempMaxRange) || DEFAULTS.tempMaxRange, 40, 120);
  if (cfg.effect === 'off') cfg.ledOn = false;
  else if (EFFECTS.some((e) => e.id === cfg.effect)) cfg.lastEffect = cfg.effect;
  let saveTimer = 0;
  function saveConfig() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg)); } catch (e) {}
    }, 120);
  }
  function persistNow() {
    clearTimeout(saveTimer);
    try { localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg)); } catch (e) {}
  }

  // ============================================================
  // 4. 运行时状态
  // ============================================================
  const runtime = {
    available: false,
    speedRatio: 0,
    signalRatio: 0,
    clockRatio: 0,
    speedMbps: 0,
    speedLabel: '',
    signalLabel: '',
    clockLabel: '',
    temp: null,
    tempRatio: 0,
    thermalLevel: 'unknown',
    label: ''
  };
  const smooth = { rx: 0, tx: 0, init: false };
  let rawData = null;
  let pollBusy = false;

  const indicatorState = { supported: null, on: null, busy: false };

  // 温控状态（v2.3.0：温度驱动灯色，不是过温保护）
  const thermal = {
    temp: null,          // 当前温度（℃）
    zones: [],           // 各传感器 [{ type, temp }]
    level: 'unknown',    // 'unknown' | 'low' | 'mid' | 'high'
    source: '',
    error: '',
    busy: false,
    lastAt: 0,
    lastTryAt: 0
  };

  // 真机 LED 硬件通道状态（/api/root_shell → AW9523B I2C / sysfs 回退）
  const hw = {
    backend: null,        // 'root' | 'user' | null
    mode: null,           // 'i2c' | 'sysfs'（当前生效的驱动模式）
    probed: false,
    i2cAvailable: false,
    i2cRegs: {},          // 探测到的 AW9523B 寄存器快照
    acquired: false,
    busy: false,
    channels: [],         // sysfs 通道 [{ name, path, max, brightness, trigger, color }]
    saved: null,          // sysfs 原始状态，用于释放时恢复
    savedI2c: null,       // AW9523B 寄存器原值，用于释放时恢复
    lastDims: new Array(AW_DIM_COUNT).fill(0), // 上一次下发的 16 路 DIM，用于差量下发
    lastCmd: '',
    lastSentAt: 0,
    failCount: 0,
    error: '',
    calRunning: false,
    calPrevLedOn: true,
    calStep: -1,
    calTimer: 0,
    fps: 0,
    daemonReady: false,   // 设备端常驻守护已安装并运行
    daemonBusy: false,
    daemonFramesSig: '',
    lastHeartbeatAt: 0
  };

  // DOM 引用
  let widget = null, widgetCanvas = null, wLabelEl = null, wModeEl = null, liveDot = null, wPowerBtn = null;
  let modal = null, previewCanvas = null, previewLabelEl = null, previewHintEl = null;
  let mainBtn = null;
  // UTools-Beautifier（Web重构）「扩展」分组内面板引用
  let panelEl = null, extCanvas = null, extStatusEl = null, extWidgetBtn = null, extToggleBtn = null, extPowerBtn = null, extPowerLabel = null;

  let rafId = 0, pollTimer = 0, bgWatchdogTimer = 0, lastFrame = 0, lastLabelAt = 0;
  let lastTickAt = 0; // 最近一次 rAF 驱动的时刻（用于探测 rAF 停摆）
  // 后台保活：页面隐藏 / 窗口被遮挡时 rAF 停摆，用 Worker 节拍器继续驱动灯效与数据轮询
  const bg = { started: false, worker: null, workerUrl: '', lastBeat: 0, lastPoll: 0, fallbackTimer: 0 };
  let dragState = null;
  let modalOpen = false;

  // ============================================================
  // 5. 设备数据（网速 / 信号）
  // ============================================================
  function syncAuth() {
    try {
      const token = localStorage.getItem('kano_sms_token');
      if (!token) return;
      try { if (typeof KANO_TOKEN !== 'undefined' && !KANO_TOKEN) KANO_TOKEN = token; } catch (e) {}
      try {
        if (typeof common_headers !== 'undefined' && common_headers && !common_headers.authorization) {
          common_headers.authorization = token;
        }
      } catch (e) {}
    } catch (e) {}
  }

  async function fetchDeviceData() {
    syncAuth();
    // 首选页面自带的 getData（自带签名与鉴权头）
    try {
      if (typeof getData === 'function') {
        const params = new URLSearchParams();
        params.append('multi_data', '1');
        params.append('cmd', DATA_CMDS);
        const res = await getData(params);
        if (res && typeof res === 'object' && !Array.isArray(res)) return res;
      }
    } catch (e) {}
    // 兜底：直接请求（页面已包装 window.fetch 自动加签名）
    try {
      const base = (typeof KANO_baseURL !== 'undefined' && KANO_baseURL) ? KANO_baseURL : '/api';
      const headers = (typeof common_headers !== 'undefined' && common_headers) ? Object.assign({}, common_headers) : {};
      const url = base + '/goform/goform_get_cmd_process?multi_data=1&isTest=false&cmd=' + DATA_CMDS + '&_=' + Date.now();
      const res = await fetch(url, { headers });
      if (!res || !res.ok) return null;
      const json = await res.json();
      return (json && typeof json === 'object') ? json : null;
    } catch (e) {
      return null;
    }
  }

  async function poll(force) {
    if (pollBusy) return;
    // 灯条隐藏 / 控制台关闭时，只要 LED 还在显示数据类内容（含后台运行）就继续拉数据
    if (!isWidgetVisible() && !modalOpen && !(cfg.ledOn && needsData())) return;
    // LED 总开关关闭时无需拉取设备数据（手动刷新 / 重新点亮时 force 放行）
    if (!cfg.ledOn && !force) return;
    pollBusy = true;
    try {
      const res = await fetchDeviceData();
      if (res && typeof res === 'object') {
        rawData = res;
        runtime.available = true;
        const rx = Math.max(0, toNum(res.realtime_rx_thrpt) || 0);
        const tx = Math.max(0, toNum(res.realtime_tx_thrpt) || 0);
        if (!smooth.init) { smooth.rx = rx; smooth.tx = tx; smooth.init = true; }
        else {
          smooth.rx += (rx - smooth.rx) * 0.45;
          smooth.tx += (tx - smooth.tx) * 0.45;
        }
      } else {
        runtime.available = false;
      }
    } finally {
      pollBusy = false;
    }
  }

  // ============================================================
  // 5.5 温控：设备温度读取 + 阈值分档（温度改变 → 灯色改变）
  //   ≤ tempLow 低温色（默认白）；tempLow~tempHigh 中温色（默认蓝）；
  //   > tempHigh 高温色（默认红）；可开启闪烁（参考 V50 温控指示灯）
  // ============================================================
  const TEMP_LEVEL_NAMES = { low: '低温', mid: '中温', high: '高温', unknown: '未知' };

  function thermalColor(level) {
    const lv = level || thermal.level;
    if (lv === 'low') return cfg.tempColorLow;
    if (lv === 'mid') return cfg.tempColorMid;
    if (lv === 'high') return cfg.tempColorHigh;
    return cfg.tempColorLow;
  }

  function thermalLabel() {
    const t = thermal.temp;
    if (t === null || t === undefined) return '温度未知';
    let txt = t.toFixed(1) + '℃ · ' + (TEMP_LEVEL_NAMES[thermal.level] || '未知');
    if (!cfg.tempControl) txt += '（温控灯效已关）';
    return txt;
  }

  function evalThermal() {
    const t = thermal.temp;
    if (t === null || t === undefined) { thermal.level = 'unknown'; return; }
    const low = cfg.tempLow;
    const high = Math.max(cfg.tempLow + 1, cfg.tempHigh);
    if (t <= low) thermal.level = 'low';
    else if (t <= high) thermal.level = 'mid';
    else thermal.level = 'high';
  }

  function applyThermalData(payload, source) {
    if (!payload || payload.temp === null || payload.temp === undefined) return false;
    thermal.temp = payload.temp;
    thermal.zones = Array.isArray(payload.zones) ? payload.zones : [];
    thermal.source = source || '';
    thermal.error = '';
    thermal.lastAt = Date.now();
    evalThermal();
    updateThermalUI();
    return true;
  }

  async function readThermalFromBaseInfo() {
    try {
      // 本地 file:// 预览页没有 /api，直接走 getData 兜底，避免无意义的网络报错
      if (typeof location !== 'undefined' && location.protocol === 'file:') return null;
      const base = (typeof KANO_baseURL !== 'undefined' && KANO_baseURL) ? KANO_baseURL : '/api';
      const headers = (typeof common_headers !== 'undefined' && common_headers) ? Object.assign({}, common_headers) : {};
      const res = await fetch(base + '/baseDeviceInfo?_=' + Date.now(), { headers });
      if (!res || !res.ok) return null;
      const json = await res.json();
      return parseThermalPayload(json);
    } catch (e) {
      return null;
    }
  }

  async function readThermalFromGetData() {
    try {
      if (typeof getData !== 'function') return null;
      const params = new URLSearchParams();
      params.append('cmd', 'cpu_temp,cpu_temp_list');
      const res = await getData(params);
      return parseThermalPayload(res);
    } catch (e) {
      return null;
    }
  }

  async function readThermalFromRootShell() {
    if (hw.backend !== 'root') return null;
    try {
      const res = await callRootShell(
        'for z in /sys/class/thermal/thermal_zone*; do echo "$(cat $z/type 2>/dev/null)|$(cat $z/temp 2>/dev/null)"; done',
        4000
      );
      if (!res.ok) return null;
      const zones = [];
      String(res.content || '').split(/\r?\n/).forEach((line) => {
        const p = line.trim().split('|');
        if (p.length < 2) return;
        const t = normalizeTemp(p[1]);
        if (t !== null) zones.push({ type: p[0] || 'thermal', temp: t });
      });
      if (!zones.length) return null;
      return { temp: Math.max.apply(null, zones.map((z) => z.temp)), zones };
    } catch (e) {
      return null;
    }
  }

  async function pollThermal(force) {
    if (thermal.busy) return;
    const gap = Math.max(2, Number(cfg.tempPollSec) || 5) * 1000;
    const now = Date.now();
    if (!force && now - thermal.lastTryAt < gap) return;
    thermal.busy = true;
    thermal.lastTryAt = now;
    try {
      let payload = await readThermalFromBaseInfo();
      let source = '/api/baseDeviceInfo';
      if (!payload) {
        payload = await readThermalFromGetData();
        source = '设备接口';
      }
      if (!payload && rawData) {
        payload = parseThermalPayload(rawData);
        source = '状态数据';
      }
      if (!payload) {
        payload = await readThermalFromRootShell();
        source = 'root shell 热区';
      }
      if (payload) {
        applyThermalData(payload, source);
      } else {
        thermal.error = '未获取到设备温度（请确认 UFI-TOOLS 已登录或高级功能 root shell 可用）';
        if (thermal.temp === null) evalThermal();
        updateThermalUI();
      }
    } finally {
      thermal.busy = false;
    }
  }

  function updateThermalUI() {
    const badge = document.getElementById('v50led-temp-badge');
    const desc = document.getElementById('v50led-temp-desc');
    const zonesEl = document.getElementById('v50led-temp-zones');
    if (badge) {
      badge.textContent = thermal.temp === null ? '--℃' : thermal.temp.toFixed(1) + '℃';
      badge.classList.toggle('is-on', thermal.level === 'low');
      badge.classList.toggle('is-warn', thermal.level === 'mid');
      badge.classList.toggle('is-danger', thermal.level === 'high');
    }
    if (desc) {
      if (thermal.temp === null) {
        desc.textContent = thermal.error || '等待温度数据…';
        desc.classList.toggle('is-error', !!thermal.error);
      } else {
        const lv = TEMP_LEVEL_NAMES[thermal.level] || '未知';
        let txt = thermalLabel() + ' · ' + lv + '灯色 ' + thermalColor().toUpperCase();
        if (thermal.source) txt += ' · 来源 ' + thermal.source;
        if (thermal.lastAt) txt += ' · ' + pad2(new Date(thermal.lastAt).getHours()) + ':' + pad2(new Date(thermal.lastAt).getMinutes()) + ':' + pad2(new Date(thermal.lastAt).getSeconds());
        desc.textContent = txt;
        desc.classList.toggle('is-error', false);
      }
    }
    if (zonesEl) {
      zonesEl.textContent = thermal.zones.length
        ? '传感器：' + thermal.zones.map((z) => z.type + ' ' + z.temp.toFixed(1) + '℃').join(' · ')
        : '';
    }
  }

  function computeSignal(raw, mode) {
    if (!raw) return { ratio: 0, label: '信号未知' };
    const bars = toNum(raw.network_signalbar);
    const r5 = toNum(raw.Z5g_rsrp);
    const r4 = toNum(raw.lte_rsrp);

    let rsrp = null, kind = '';
    if (r5 !== null && r5 < 0) { rsrp = r5; kind = '5G'; }
    else if (r4 !== null && r4 < 0) { rsrp = r4; kind = '4G'; }

    const useBars = mode === 'bars' || (mode === 'auto' && rsrp === null);
    if (useBars) {
      if (bars !== null && bars >= 0) {
        const score = clamp((bars / 5) * 100, 0, 100);
        return { ratio: score / 100, label: '信号 ' + Math.round(bars) + '/5 · ' + Math.round(score) + ' 分' };
      }
      return { ratio: 0, label: '信号未知' };
    }

    if (rsrp !== null) {
      // RSRP: -125dBm → 0 分，-81dBm → 100 分（与 UFI-TOOLS 信号条一致）
      const rsrpScore = clamp(((rsrp + 125) / 44) * 100, 0, 100);
      let score = rsrpScore;
      const sinr = kind === '5G' ? toNum(raw.Nr_snr) : toNum(raw.Lte_snr);
      if (sinr !== null && sinr > -50 && sinr < 60) {
        const sinrScore = clamp(((sinr + 10) / 40) * 100, 0, 100);
        score = rsrpScore * 0.7 + sinrScore * 0.3;
      }
      score = Math.round(clamp(score, 0, 100));
      return { ratio: score / 100, label: kind + ' ' + score + ' 分 · ' + Math.round(rsrp) + ' dBm' };
    }
    return { ratio: 0, label: '信号未知' };
  }

  function computeRuntime() {
    const now = new Date();
    runtime.clockRatio = (now.getSeconds() + now.getMilliseconds() / 1000) / 60;
    runtime.clockLabel = pad2(now.getHours()) + ':' + pad2(now.getMinutes()) + ':' + pad2(now.getSeconds());

    const rx = smooth.rx, tx = smooth.tx;
    let sel = rx;
    if (cfg.speedSource === 'tx') sel = tx;
    else if (cfg.speedSource === 'both') sel = rx + tx;
    const mbps = (sel * 8) / 1e6;
    runtime.speedMbps = mbps;
    runtime.speedRatio = clamp(mbps / Math.max(1, Number(cfg.speedMax) || 100), 0, 1);
    if (cfg.speedSource === 'both') runtime.speedLabel = '↓' + fmtRate(rx) + '  ↑' + fmtRate(tx);
    else runtime.speedLabel = (cfg.speedSource === 'tx' ? '↑ ' : '↓ ') + fmtRate(sel);

    const sig = computeSignal(rawData, cfg.signalSource);
    runtime.signalRatio = sig.ratio;
    runtime.signalLabel = sig.label;

    evalThermal();
    runtime.temp = thermal.temp;
    runtime.thermalLevel = thermal.level;
    runtime.tempRatio = thermal.temp === null ? 0 : clamp((thermal.temp - 30) / Math.max(1, (Number(cfg.tempMaxRange) || 80) - 30), 0, 1);

    if (cfg.content === 'effect') {
      if (cfg.effect === 'temp') {
        runtime.label = thermal.temp === null ? '温控 · 等待温度…' : ('温控 · ' + thermal.temp.toFixed(1) + '℃ · ' + (TEMP_LEVEL_NAMES[thermal.level] || ''));
      } else {
        runtime.label = effectName(cfg.effect) + ' · ' + LED_COUNT + ' 灯珠';
      }
    } else if (cfg.content === 'speed') runtime.label = runtime.available ? runtime.speedLabel : '等待设备数据…';
    else if (cfg.content === 'signal') runtime.label = runtime.available ? runtime.signalLabel : '等待设备数据…';
    else if (cfg.content === 'temp') runtime.label = thermal.temp === null ? '等待温度数据…' : ('温度 ' + thermal.temp.toFixed(1) + '℃');
    else runtime.label = runtime.clockLabel;
    if (!cfg.ledOn) runtime.label = 'LED 已关闭';
    return runtime;
  }

  const needsData = () => cfg.content !== 'effect';
  const modeName = () => (cfg.content === 'effect' ? effectName(cfg.effect) : contentName(cfg.content));

  // ============================================================
  // 6. 灯效计算引擎
  // ============================================================
  function computeLedsBase(t) {
    const n = LED_COUNT;
    const out = new Array(n);
    const c1 = hexToRgb(cfg.color);
    const c2 = hexToRgb(cfg.color2);
    const s = clamp(Number(cfg.speed) || 1, 0.05, 6);

    // LED 总开关关闭：全部灯珠熄灭（保留暗色镜片与灯带外壳）
    if (!cfg.ledOn) {
      for (let i = 0; i < n; i++) out[i] = { c: c1, a: 0 };
      return out;
    }

    // ---------- 纯灯效模式 ----------
    if (cfg.content === 'effect') {
      const mode = cfg.effect;
      if (mode === 'off') {
        for (let i = 0; i < n; i++) out[i] = { c: c1, a: 0 };
        return out;
      }
      if (mode === 'manual') {
        // 逐颗自定义：6 颗灯珠各自独立颜色 / 亮度 / 开关
        const list = Array.isArray(cfg.leds) ? cfg.leds : DEFAULTS.leds;
        for (let i = 0; i < n; i++) {
          const item = list[i] || DEFAULTS.leds[i];
          const c = hexToRgb(item.color || '#ffffff');
          const a = item.on === false ? 0 : clamp(Number(item.bright) / 100, 0, 1);
          out[i] = { c, a };
        }
        return out;
      }
      if (mode === 'temp') {
        // 温控灯效：设备温度改变 → 灯色随之改变（默认白 / 蓝 / 红），可闪烁
        if (!cfg.tempControl) {
          for (let i = 0; i < n; i++) out[i] = { c: c1, a: 1 };
          return out;
        }
        const tc = hexToRgb(thermalColor());
        if (thermal.temp === null || thermal.temp === undefined) {
          for (let i = 0; i < n; i++) out[i] = { c: tc, a: 0.25 };
          return out;
        }
        const interval = Math.max(0.15, Number(cfg.tempBlinkSec) || 0.5);
        const on = !cfg.tempBlink || ((t / interval) % 2) < 1;
        for (let i = 0; i < n; i++) out[i] = { c: tc, a: on ? 1 : 0.02 };
        return out;
      }
      if (mode === 'solid') {
        for (let i = 0; i < n; i++) out[i] = { c: c1, a: 1 };
        return out;
      }
      if (mode === 'breath') {
        const k = 0.26 + 0.74 * (0.5 + 0.5 * Math.sin(t * 2.4 * s));
        for (let i = 0; i < n; i++) out[i] = { c: c1, a: k };
        return out;
      }
      if (mode === 'blink') {
        const on = ((t * 1.6 * s) % 1) < 0.5;
        for (let i = 0; i < n; i++) out[i] = { c: c1, a: on ? 1 : 0.02 };
        return out;
      }
      if (mode === 'marquee') {
        // 跑马灯：一段亮起的灯珠块沿灯带循环移动
        const block = Math.max(2, Math.round(n / 3));
        const period = n + block;
        const shift = Math.floor(t * 7 * s) % period;
        for (let i = 0; i < n; i++) {
          const d = (i - shift + period * 2) % period;
          if (d < block) {
            const k = block > 1 ? d / (block - 1) : 0;
            out[i] = { c: mixRgb(c1, c2, k), a: 1 };
          } else {
            out[i] = { c: c1, a: 0.05 };
          }
        }
        return out;
      }
      if (mode === 'flow') {
        // 流水灯：单点流光 + 渐隐拖尾
        const tail = Math.max(3, Math.round(n / 2));
        const period = n + tail + 2;
        const head = (t * 6.5 * s) % period;
        for (let i = 0; i < n; i++) {
          const d = (head - i + period) % period;
          if (d < tail) {
            const k = d / tail;
            out[i] = { c: mixRgb(c1, c2, k), a: Math.pow(1 - k, 1.3) };
          } else {
            out[i] = { c: c1, a: 0.04 };
          }
        }
        return out;
      }
      if (mode === 'rainbow') {
        for (let i = 0; i < n; i++) {
          const hue = ((i / n) + t * 0.14 * s) % 1;
          out[i] = { c: hsvToRgb(hue, 0.82, 1), a: 1 };
        }
        return out;
      }
      if (mode === 'police') {
        // 警灯：左右两半交替爆闪
        const phase = Math.floor(t * 4 * s) % 2;
        const half = Math.ceil(n / 2);
        for (let i = 0; i < n; i++) {
          const left = i < half;
          const active = (left && phase === 0) || (!left && phase === 1);
          out[i] = { c: left ? c1 : c2, a: active ? 1 : 0.03 };
        }
        return out;
      }
      if (mode === 'meteor') {
        // 流星：长拖尾划过 + 随机星点闪烁
        const tail = Math.max(3, Math.round(n / 2));
        const period = n + tail + 8;
        const head = (t * 4.6 * s) % period;
        const tick = Math.floor(t * 1.6 * s);
        for (let i = 0; i < n; i++) {
          const d = (head - i + period) % period;
          if (d < tail) {
            const k = d / tail;
            out[i] = { c: mixRgb(c1, c2, k), a: Math.pow(1 - k, 1.6) };
          } else {
            const h = hash01(i * 37.13 + tick * 11.7);
            out[i] = { c: c2, a: h > 0.86 ? 0.45 : 0.02 };
          }
        }
        return out;
      }
    }

    // ---------- 数据进度条模式 ----------
    let ratio = 0;
    if (cfg.content === 'speed') ratio = runtime.speedRatio;
    else if (cfg.content === 'signal') ratio = runtime.signalRatio;
    else if (cfg.content === 'clock') ratio = runtime.clockRatio;
    else if (cfg.content === 'temp') ratio = runtime.tempRatio;
    ratio = clamp(ratio || 0, 0, 1);

    const p1 = hexToRgb(cfg.progressColor);
    const p2 = hexToRgb(cfg.progressColor2);
    const track = hexToRgb(cfg.trackColor);
    const tempActive = cfg.content === 'temp' && cfg.tempControl && thermal.temp !== null && thermal.temp !== undefined;
    const tempFill = tempActive ? hexToRgb(thermalColor()) : null;
    const fill = ratio * n;
    const full = Math.floor(fill);

    for (let i = 0; i < n; i++) {
      const grad = n > 1 ? i / (n - 1) : 0;
      if (i < full) {
        out[i] = { c: tempFill || mixRgb(p1, p2, grad), a: 1 };
      } else if (i === full && fill - full > 0.06) {
        // 边界灯珠按比例点亮，让进度条更平滑
        out[i] = { c: tempFill || mixRgb(p1, p2, grad), a: fill - full };
      } else {
        out[i] = { c: track, a: 0.3 };
      }
    }
    return out;
  }

  // 统一后处理：L5 仅白色通道（非白色时屏蔽，预览与真机共用）
  function computeLeds(t) {
    const out = computeLedsBase(t);
    if (!Array.isArray(out)) return out;
    if (cfg.maskL5 && out[4] && out[4].a > 0 && l5NeedsMask(out[4].c)) {
      out[4] = { c: out[4].c, a: 0, masked: true };
    }
    return out;
  }

  // ============================================================
  // 7. Canvas 渲染
  // ============================================================
  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function renderStrip(canvas, t) {
    if (!canvas) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w < 2 || h < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // 灯带底板
    roundRect(ctx, 0.5, 0.5, w - 1, h - 1, Math.min(16, h * 0.3));
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, 'rgba(20,28,44,0.94)');
    bg.addColorStop(1, 'rgba(6,9,16,0.96)');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.stroke();

    // 顶部高光
    const hl = ctx.createLinearGradient(0, 0, 0, h * 0.5);
    hl.addColorStop(0, 'rgba(255,255,255,0.06)');
    hl.addColorStop(1, 'rgba(255,255,255,0)');
    roundRect(ctx, 1.5, 1.5, w - 3, h * 0.46, Math.min(14, h * 0.26));
    ctx.fillStyle = hl;
    ctx.fill();

    const n = LED_COUNT;
    const padX = Math.max(10, w * 0.036);
    const innerW = w - padX * 2;
    const cell = innerW / n;
    const cy = h / 2;
    const ledR = Math.min(cell * 0.28, h * 0.23);
    const bright = clamp(Number(cfg.brightness) || 0.9, 0.05, 1);
    const leds = computeLeds(t);

    for (let i = 0; i < n; i++) {
      const cx = padX + cell * (i + 0.5);
      const led = leds[i] || { c: [120, 120, 120], a: 0 };
      const a = clamp(led.a * bright, 0, 1);

      // 灯珠槽位
      ctx.beginPath();
      ctx.arc(cx, cy, ledR, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,0.045)';
      ctx.fill();

      if (a > 0.012) {
        // 外发光
        const gr = ledR * 3;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, gr);
        g.addColorStop(0, rgba(led.c, 0.42 * a));
        g.addColorStop(0.5, rgba(led.c, 0.14 * a));
        g.addColorStop(1, rgba(led.c, 0));
        ctx.beginPath();
        ctx.arc(cx, cy, gr, 0, TAU);
        ctx.fillStyle = g;
        ctx.fill();

        // 灯珠本体（中心偏白 + 边缘原色）
        const cg = ctx.createRadialGradient(cx - ledR * 0.3, cy - ledR * 0.35, ledR * 0.08, cx, cy, ledR);
        cg.addColorStop(0, rgba(mixRgb(led.c, [255, 255, 255], 0.72 * a), Math.min(1, 0.5 + 0.5 * a)));
        cg.addColorStop(0.58, rgba(led.c, 0.95));
        cg.addColorStop(1, rgba(scaleRgb(led.c, 0.72), 0.9));
        ctx.beginPath();
        ctx.arc(cx, cy, ledR, 0, TAU);
        ctx.fillStyle = cg;
        ctx.fill();
      } else {
        // 熄灭的灯珠：暗色镜片
        ctx.beginPath();
        ctx.arc(cx, cy, ledR, 0, TAU);
        ctx.fillStyle = 'rgba(255,255,255,0.055)';
        ctx.fill();
      }
    }
  }

  // ============================================================
  // 8. 样式注入
  // ============================================================
  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #v50led-portal { display: contents !important; }
      #v50led-widget, #v50led-modal {
        --v50-text: #e7edf6;
        --v50-muted: rgba(226, 234, 246, 0.56);
        --v50-line: rgba(255, 255, 255, 0.09);
        --v50-accent: #22d3ee;
        --v50-accent-2: #6366f1;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
        box-sizing: border-box;
        -webkit-tap-highlight-color: transparent;
      }
      #v50led-widget *, #v50led-modal *, #v50led-modal *::before, #v50led-modal *::after { box-sizing: border-box; }

      /* ---------------- 悬浮灯条 ---------------- */
      #v50led-widget {
        position: fixed;
        left: 0; top: 0;
        z-index: 2147482500;
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 9px 12px 7px;
        border-radius: 18px;
        background: linear-gradient(180deg, rgba(16, 23, 36, 0.88), rgba(8, 12, 20, 0.93));
        border: 1px solid rgba(255, 255, 255, 0.1);
        box-shadow: 0 18px 50px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.06);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        color: var(--v50-text);
        user-select: none;
        -webkit-user-select: none;
      }
      #v50led-widget.v50led-size-sm { width: 280px; }
      #v50led-widget.v50led-size-md { width: 360px; }
      #v50led-widget.v50led-size-lg { width: 460px; }
      #v50led-widget.v50led-size-sm canvas { height: 44px; }
      #v50led-widget.v50led-size-md canvas { height: 54px; }
      #v50led-widget.v50led-size-lg canvas { height: 64px; }
      .v50led-w-head {
        display: flex;
        align-items: center;
        gap: 7px;
        cursor: grab;
        touch-action: none;
        min-height: 22px;
      }
      .v50led-w-head:active { cursor: grabbing; }
      .v50led-w-dot {
        width: 8px; height: 8px; border-radius: 50%;
        background: #34d399; box-shadow: 0 0 10px #34d399;
        flex: 0 0 auto;
        transition: background 0.3s, box-shadow 0.3s;
      }
      .v50led-w-dot.is-wait { background: #f59e0b; box-shadow: 0 0 10px #f59e0b; }
      .v50led-w-dot.is-off { background: #64748b; box-shadow: none; }
      .v50led-w-title { font-size: 12px; font-weight: 800; letter-spacing: 0.06em; white-space: nowrap; }
      .v50led-w-sub {
        font-size: 11px; color: var(--v50-muted);
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0;
      }
      .v50led-w-spacer { flex: 1 1 auto; }
      .v50led-w-btn {
        width: 22px; height: 22px; border-radius: 8px; border: 0; padding: 0;
        background: transparent; color: var(--v50-muted); cursor: pointer;
        font-size: 12px; line-height: 1; flex: 0 0 auto;
        display: inline-flex; align-items: center; justify-content: center;
        transition: background 0.15s, color 0.15s;
      }
      .v50led-w-btn:hover { background: rgba(255, 255, 255, 0.1); color: #fff; }
      .v50led-w-power { color: var(--v50-muted); }
      .v50led-w-power.is-on { color: #67e8f9; }
      .v50led-w-power.is-on:hover { background: rgba(34, 211, 238, 0.18); color: #a5f3fc; }
      .v50led-w-power:not(.is-on) { color: #f87171; }
      .v50led-w-power:not(.is-on):hover { background: rgba(248, 113, 113, 0.18); color: #fecaca; }
      #v50led-widget canvas { display: block; width: 100%; border-radius: 12px; }
      .v50led-w-label {
        font: 11px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
        color: #9fb3c8; text-align: center; min-height: 15px; letter-spacing: 0.02em;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }

      /* ---------------- 控制面板 ---------------- */
      #v50led-modal {
        position: fixed; inset: 0; z-index: 2147483000;
        display: none; align-items: center; justify-content: center;
        padding: 16px;
        background: rgba(3, 6, 12, 0.62);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        color: var(--v50-text);
      }
      #v50led-modal.is-open { display: flex; animation: v50ledFade 0.18s ease; }
      @keyframes v50ledFade { from { opacity: 0; } to { opacity: 1; } }
      @keyframes v50ledPop { from { opacity: 0; transform: translateY(10px) scale(0.985); } to { opacity: 1; transform: none; } }
      .v50led-modal {
        width: min(760px, 96vw);
        max-height: 90vh;
        display: flex; flex-direction: column;
        border-radius: 22px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        background:
          radial-gradient(900px 320px at 8% -12%, rgba(34, 211, 238, 0.16), transparent 60%),
          radial-gradient(700px 320px at 100% 0%, rgba(99, 102, 241, 0.18), transparent 55%),
          linear-gradient(180deg, #101724 0%, #0a0f18 100%);
        box-shadow: 0 40px 100px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.06);
        overflow: hidden;
        animation: v50ledPop 0.2s ease;
      }
      .v50led-m-head {
        display: flex; align-items: center; justify-content: space-between; gap: 12px;
        padding: 14px 22px 10px;
      }
      .v50led-m-titlewrap { display: flex; align-items: center; gap: 12px; min-width: 0; }
      .v50led-m-badge {
        width: 40px; height: 40px; border-radius: 13px; flex: 0 0 auto;
        display: flex; align-items: center; justify-content: center;
        font-size: 11px; font-weight: 900; letter-spacing: 0.04em;
        color: #06121c;
        background: linear-gradient(135deg, #67e8f9, #818cf8);
        box-shadow: 0 8px 24px rgba(34, 211, 238, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.5);
      }
      .v50led-m-title {
        font-size: 17px; font-weight: 850; letter-spacing: 0.01em;
        background: linear-gradient(90deg, #f0fbff, #67e8f9 55%, #a5b4fc);
        -webkit-background-clip: text; background-clip: text; color: transparent;
        white-space: nowrap;
      }
      .v50led-m-sub { font-size: 11px; color: var(--v50-muted); margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .v50led-icon-btn {
        width: 32px; height: 32px; border-radius: 10px; border: 1px solid rgba(255, 255, 255, 0.1);
        background: rgba(255, 255, 255, 0.04); color: var(--v50-muted); cursor: pointer;
        font-size: 13px; line-height: 1; flex: 0 0 auto;
        display: inline-flex; align-items: center; justify-content: center;
        transition: 0.15s;
      }
      .v50led-icon-btn:hover { background: rgba(255, 255, 255, 0.1); color: #fff; }
      .v50led-m-tabs {
        display: flex; gap: 6px; padding: 0 22px 10px;
      }
      .v50led-tab-btn {
        flex: 1; padding: 9px 0; border-radius: 12px; border: 1px solid transparent;
        background: transparent; color: var(--v50-muted); cursor: pointer;
        font-size: 13px; font-weight: 650; transition: 0.18s;
      }
      .v50led-tab-btn:hover { color: #fff; background: rgba(255, 255, 255, 0.05); }
      .v50led-tab-btn.is-active {
        color: #a5f3fc;
        background: rgba(34, 211, 238, 0.13);
        border-color: rgba(34, 211, 238, 0.32);
        box-shadow: 0 6px 18px rgba(34, 211, 238, 0.1);
      }
      .v50led-m-body { padding: 0 22px 6px; overflow-y: auto; flex: 1 1 auto; min-height: 0; }
      .v50led-m-body::-webkit-scrollbar { width: 8px; }
      .v50led-m-body::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.12); border-radius: 99px; }

      .v50led-preview {
        position: relative;
        border-radius: 16px;
        background: #070b12;
        border: 1px solid rgba(255, 255, 255, 0.08);
        padding: 8px 8px 6px;
        margin-bottom: 10px;
      }
      .v50led-preview canvas { display: block; width: 100%; height: 80px; border-radius: 12px; }
      .v50led-preview-meta {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 7px 4px 0;
        font: 11px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        color: #9fb3c8;
      }
      .v50led-preview-meta #v50led-preview-hint { color: rgba(226, 234, 246, 0.42); flex: 0 0 auto; }
      .v50led-preview-tools { display: inline-flex; align-items: center; gap: 10px; flex: 0 0 auto; }
      .v50led-power-ctl {
        display: inline-flex; align-items: center; gap: 6px; cursor: pointer;
        color: #a5f3fc; font-weight: 700; letter-spacing: 0.02em;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
        font-size: 11px;
      }
      .v50led-power-ctl.is-off { color: rgba(226, 234, 246, 0.55); }
      .v50led-switch.v50led-switch-sm { width: 34px; height: 18px; }
      .v50led-switch.v50led-switch-sm span::after { top: 2px; left: 2px; width: 14px; height: 14px; }
      .v50led-switch.v50led-switch-sm input:checked + span::after { transform: translateX(16px); }

      .v50led-pane { display: none; padding-bottom: 6px; }
      .v50led-pane.is-active { display: block; animation: v50ledFade 0.18s ease; }
      .v50led-sec-title {
        font-size: 11px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase;
        color: rgba(226, 234, 246, 0.46);
        margin: 10px 0 6px;
      }
      .v50led-sec-title:first-child { margin-top: 2px; }
      .v50led-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
      .v50led-mode {
        position: relative;
        display: flex; flex-direction: column; gap: 3px; align-items: flex-start;
        padding: 8px 11px; border-radius: 14px;
        border: 1px solid rgba(255, 255, 255, 0.08);
        background: rgba(255, 255, 255, 0.035);
        color: var(--v50-text); cursor: pointer; text-align: left;
        transition: 0.18s; font: inherit;
      }
      .v50led-mode:hover { background: rgba(255, 255, 255, 0.06); border-color: rgba(255, 255, 255, 0.16); }
      .v50led-mode.is-active {
        border-color: rgba(34, 211, 238, 0.62);
        background: linear-gradient(180deg, rgba(34, 211, 238, 0.15), rgba(34, 211, 238, 0.05));
        box-shadow: 0 0 0 1px rgba(34, 211, 238, 0.22), 0 10px 26px rgba(34, 211, 238, 0.12);
      }
      .v50led-mode.is-active::after {
        content: ""; position: absolute; top: 9px; right: 9px;
        width: 7px; height: 7px; border-radius: 50%;
        background: #22d3ee; box-shadow: 0 0 10px #22d3ee;
      }
      .v50led-mode-name { font-size: 13px; font-weight: 750; }
      .v50led-mode-desc { font-size: 11px; color: var(--v50-muted); line-height: 1.35; }

      .v50led-row {
        display: flex; align-items: center; gap: 12px;
        padding: 5px 0; min-height: 40px;
      }
      .v50led-row-label { flex: 0 0 84px; font-size: 13px; color: rgba(231, 237, 246, 0.86); }
      .v50led-row input[type="range"] {
        flex: 1 1 auto; min-width: 0; height: 4px; border-radius: 99px;
        -webkit-appearance: none; appearance: none;
        background: linear-gradient(90deg, rgba(34, 211, 238, 0.65), rgba(99, 102, 241, 0.65));
        outline: none; cursor: pointer;
      }
      .v50led-row input[type="range"]::-webkit-slider-thumb {
        -webkit-appearance: none; appearance: none;
        width: 16px; height: 16px; border-radius: 50%;
        background: #fff; border: 3px solid #22d3ee;
        box-shadow: 0 0 12px rgba(34, 211, 238, 0.6); cursor: grab;
      }
      .v50led-row input[type="range"]::-moz-range-thumb {
        width: 12px; height: 12px; border-radius: 50%;
        background: #fff; border: 3px solid #22d3ee;
        box-shadow: 0 0 12px rgba(34, 211, 238, 0.6); cursor: grab;
      }
      .v50led-val {
        flex: 0 0 52px; text-align: right;
        font: 12px/1 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        color: #a5f3fc;
      }
      .v50led-colorctl { display: flex; align-items: center; gap: 8px; flex: 1 1 auto; flex-wrap: wrap; }
      .v50led-colorctl input[type="color"] {
        width: 34px; height: 34px; padding: 2px; border-radius: 10px;
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: rgba(255, 255, 255, 0.05); cursor: pointer;
      }
      .v50led-hex {
        font: 11px/1 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        color: var(--v50-muted); min-width: 58px;
      }
      .v50led-swatches { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
      .v50led-swatch {
        width: 20px; height: 20px; border-radius: 50%; border: 0; padding: 0;
        background: var(--c, #22d3ee); cursor: pointer;
        box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.25), 0 2px 6px rgba(0, 0, 0, 0.4);
        transition: transform 0.12s;
      }
      .v50led-swatch:hover { transform: scale(1.15); }

      .v50led-seg {
        display: inline-flex; padding: 3px; gap: 2px;
        border-radius: 12px; background: rgba(0, 0, 0, 0.28);
        border: 1px solid rgba(255, 255, 255, 0.07);
        flex-wrap: wrap;
      }
      .v50led-seg button {
        padding: 6px 12px; border-radius: 9px; border: 0; background: transparent;
        color: var(--v50-muted); font-size: 12px; cursor: pointer; transition: 0.15s;
      }
      .v50led-seg button:hover { color: #fff; }
      .v50led-seg button.is-active {
        background: rgba(34, 211, 238, 0.16); color: #a5f3fc;
        box-shadow: inset 0 0 0 1px rgba(34, 211, 238, 0.35);
      }
      .v50led-num {
        width: 92px; padding: 8px 10px; border-radius: 10px;
        border: 1px solid rgba(255, 255, 255, 0.12);
        background: rgba(0, 0, 0, 0.25); color: var(--v50-text);
        font: 13px/1 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        outline: none;
      }
      .v50led-num:focus { border-color: rgba(34, 211, 238, 0.5); }
      .v50led-unit { font-size: 12px; color: var(--v50-muted); flex: 0 0 auto; }
      .v50led-chips { display: inline-flex; gap: 6px; flex-wrap: wrap; }
      .v50led-chips button {
        padding: 5px 10px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.1);
        background: rgba(255, 255, 255, 0.04); color: var(--v50-muted);
        font-size: 11px; cursor: pointer; transition: 0.15s;
      }
      .v50led-chips button:hover { color: #fff; border-color: rgba(255, 255, 255, 0.2); }
      .v50led-chips button.is-active {
        color: #a5f3fc; border-color: rgba(34, 211, 238, 0.45);
        background: rgba(34, 211, 238, 0.12);
      }

      .v50led-switch { position: relative; display: inline-flex; width: 44px; height: 24px; cursor: pointer; flex: 0 0 auto; }
      .v50led-switch input { position: absolute; opacity: 0; width: 0; height: 0; }
      .v50led-switch span { position: absolute; inset: 0; border-radius: 999px; background: rgba(255, 255, 255, 0.14); transition: 0.2s; }
      .v50led-switch span::after {
        content: ""; position: absolute; top: 3px; left: 3px;
        width: 18px; height: 18px; border-radius: 50%; background: #fff;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4); transition: 0.2s;
      }
      .v50led-switch input:checked + span { background: linear-gradient(90deg, #22d3ee, #6366f1); }
      .v50led-switch input:checked + span::after { transform: translateX(20px); }

      .v50led-device-card {
        display: flex; align-items: center; justify-content: space-between; gap: 12px;
        padding: 12px 14px; border-radius: 14px;
        border: 1px solid rgba(255, 255, 255, 0.08);
        background: rgba(255, 255, 255, 0.035);
      }
      .v50led-device-name { font-size: 13px; font-weight: 700; }
      .v50led-device-desc { font-size: 11px; color: var(--v50-muted); margin-top: 4px; line-height: 1.4; }
      .v50led-device-desc.is-error { color: #fca5a5; }
      .v50led-hw-tag {
        display: inline-flex; align-items: center; margin-left: 6px; padding: 2px 7px;
        border-radius: 999px; font-size: 10px; font-weight: 700; vertical-align: middle;
        background: rgba(148, 163, 184, 0.16); color: #cbd5e1;
      }
      .v50led-hw-tag.is-on { background: rgba(34, 211, 238, 0.18); color: #67e8f9; }
      .v50led-tip { font-size: 11px; color: rgba(226, 234, 246, 0.42); line-height: 1.6; margin-top: 6px; }
      .v50led-inline-btns { display: flex; gap: 8px; flex-wrap: wrap; }
      .v50led-hw-map-grid {
        display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 10px;
        margin: 6px 0 8px 94px; padding: 8px 10px; border-radius: 10px;
        border: 1px solid rgba(255, 255, 255, 0.07); background: rgba(255, 255, 255, 0.025);
      }
      .v50led-hw-map-item { display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--v50-muted); }
      .v50led-hw-map-item span { flex: 0 0 24px; font-weight: 700; }
      .v50led-hw-map-item input {
        width: 100%; min-width: 0; padding: 4px 6px; border-radius: 7px; font-family: inherit; font-size: 11px;
        border: 1px solid rgba(255, 255, 255, 0.12); background: rgba(15, 23, 42, 0.45); color: #e2e8f0;
      }
      .v50led-hw-map-item input:focus { outline: 1px solid #22d3ee; }
      #v50led-modal.v50led-light .v50led-hw-map-grid { border-color: rgba(15, 23, 42, 0.1); background: rgba(15, 23, 42, 0.03); }
      #v50led-modal.v50led-light .v50led-hw-map-item input { border-color: rgba(15, 23, 42, 0.14); background: rgba(255, 255, 255, 0.85); color: #0f172a; }

      /* ---------------- v3.1.0 逐颗调色弹窗（HSV 色盘 + R/G/B 输入 + 亮度条） ---------------- */
      .v50led-hw-tag.is-warn { background: rgba(245, 158, 11, 0.18); color: #fcd34d; }
      .v50led-hw-tag.is-danger { background: rgba(239, 68, 68, 0.2); color: #fca5a5; }
      #v50led-preview-canvas, #v50led-w-canvas { cursor: pointer; }
      .v50led-led-popup {
        position: fixed; z-index: 2147483600; width: 224px; padding: 10px 12px 12px;
        border-radius: 16px; border: 1px solid rgba(255, 255, 255, 0.14);
        background: linear-gradient(180deg, rgba(17, 25, 40, 0.98), rgba(8, 12, 20, 0.99));
        color: #e7edf6; box-shadow: 0 18px 50px rgba(0, 0, 0, 0.55);
        font-family: inherit; user-select: none;
        --v50-muted: rgba(226, 234, 246, 0.56);
      }
      .v50led-led-popup.is-light {
        background: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(241, 245, 249, 0.99));
        color: #1e293b; border-color: rgba(15, 23, 42, 0.12);
        --v50-muted: rgba(51, 65, 85, 0.66);
      }
      .v50led-lp-head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
      .v50led-lp-title { font-size: 12px; font-weight: 750; flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .v50led-lp-ch { font-size: 10px; font-weight: 500; color: var(--v50-muted); margin-left: 4px; }
      .v50led-lp-close {
        width: 24px; height: 24px; border-radius: 8px; border: 1px solid rgba(255, 255, 255, 0.12);
        background: rgba(255, 255, 255, 0.05); color: inherit; cursor: pointer; font-size: 12px; line-height: 1; padding: 0;
      }
      .v50led-led-popup.is-light .v50led-lp-close { border-color: rgba(15, 23, 42, 0.14); background: #ffffff; color: #334155; }
      .v50led-lp-wheel { display: block; width: 176px; height: 176px; margin: 0 auto 8px; border-radius: 50%; cursor: crosshair; touch-action: none; }
      .v50led-lp-row { display: block; margin-bottom: 6px; }
      .v50led-lp-rgb { display: flex; gap: 8px; margin-bottom: 6px; }
      .v50led-lp-rgb-item { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 3px; }
      .v50led-lp-rgb-input {
        width: 100%; height: 34px; text-align: center; font-size: 14px; font-weight: 600;
        border-radius: 8px; border: 1px solid rgba(255, 255, 255, 0.18);
        background: rgba(255, 255, 255, 0.06); color: #e7edf6; outline: none; font-family: inherit;
        -moz-appearance: textfield; appearance: textfield;
      }
      .v50led-lp-rgb-input::-webkit-outer-spin-button, .v50led-lp-rgb-input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
      .v50led-lp-rgb-input:focus { border-color: #22d3ee; }
      .v50led-lp-rgb-item span { font-size: 10px; font-weight: 700; color: var(--v50-muted); letter-spacing: 0.5px; }
      .v50led-led-popup.is-light .v50led-lp-rgb-input { background: #ffffff; border-color: rgba(15, 23, 42, 0.18); color: #111827; }
      .v50led-lp-note-row { min-height: 14px; text-align: center; }
      .v50led-lp-note { font-size: 10px; color: rgba(226, 234, 246, 0.5); white-space: nowrap; }
      .v50led-led-popup.is-light .v50led-lp-note { color: rgba(51, 65, 85, 0.6); }
      .v50led-lp-bright { display: flex; align-items: center; gap: 8px; }
      .v50led-lp-label { font-size: 11px; color: var(--v50-muted); flex: 0 0 auto; }
      .v50led-lp-bright input[type="range"] { flex: 1; min-width: 0; accent-color: #22d3ee; }
      .v50led-lp-val {
        width: 42px; flex: 0 0 42px; font-size: 11px; color: #a5f3fc; text-align: right; font-variant-numeric: tabular-nums;
        background: rgba(15, 23, 42, 0.55); border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 6px; padding: 3px 4px; outline: none;
      }
      .v50led-lp-val:focus { border-color: #22d3ee; }
      .v50led-led-popup.is-light .v50led-lp-val { background: rgba(255, 255, 255, 0.9); border-color: rgba(15, 23, 42, 0.16); color: #0e7490; }

      .v50led-btn {
        padding: 9px 16px; border-radius: 12px; font-size: 13px; font-weight: 650;
        cursor: pointer; border: 1px solid transparent; transition: 0.18s; font-family: inherit;
      }
      .v50led-btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .v50led-btn-primary {
        background: linear-gradient(135deg, #22d3ee, #4f46e5);
        color: #fff; box-shadow: 0 10px 26px rgba(34, 211, 238, 0.25);
      }
      .v50led-btn-primary:hover { filter: brightness(1.08); transform: translateY(-1px); }
      .v50led-btn-ghost {
        background: rgba(255, 255, 255, 0.05);
        border-color: rgba(255, 255, 255, 0.12); color: var(--v50-text);
      }
      .v50led-btn-ghost:hover { background: rgba(255, 255, 255, 0.09); }

      .v50led-m-foot {
        display: flex; align-items: center; justify-content: space-between; gap: 12px;
        padding: 10px 22px 14px;
        border-top: 1px solid rgba(255, 255, 255, 0.06);
      }
      .v50led-foot-hint { font-size: 11px; color: rgba(226, 234, 246, 0.42); }

      /* ---------------- 兜底入口（页面结构异常时） ---------------- */
      #v50led_main_btn.v50led-fab {
        position: fixed; left: 16px; bottom: 16px; z-index: 2147482400;
        margin: 0 !important; padding: 8px 14px; border-radius: 999px;
        border: 1px solid rgba(34, 211, 238, 0.4);
        background: linear-gradient(135deg, rgba(16, 23, 36, 0.94), rgba(8, 12, 20, 0.96));
        color: #e7edf6; font-size: 12px; font-weight: 700; cursor: pointer;
        box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
      }

      /* ---------------- 浅色主题适配（配合 UTools-Beautifier / Web重构） ---------------- */
      #v50led-widget.v50led-light {
        --v50-text: #1e293b;
        --v50-muted: rgba(51, 65, 85, 0.66);
        background: linear-gradient(180deg, rgba(255, 255, 255, 0.94), rgba(241, 245, 249, 0.97));
        border-color: rgba(15, 23, 42, 0.1);
        box-shadow: 0 18px 44px rgba(15, 23, 42, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.8);
      }
      #v50led-widget.v50led-light .v50led-w-btn:hover { background: rgba(15, 23, 42, 0.08); color: #0f172a; }
      #v50led-widget.v50led-light .v50led-w-power.is-on { color: #0891b2; }
      #v50led-widget.v50led-light .v50led-w-power:not(.is-on) { color: #dc2626; }
      #v50led-widget.v50led-light .v50led-w-label { color: #475569; }

      #v50led-modal.v50led-light {
        --v50-text: #1e293b;
        --v50-muted: rgba(51, 65, 85, 0.66);
        background: rgba(15, 23, 42, 0.36);
      }
      #v50led-modal.v50led-light .v50led-modal {
        border-color: rgba(15, 23, 42, 0.08);
        background:
          radial-gradient(900px 320px at 8% -12%, rgba(34, 211, 238, 0.14), transparent 60%),
          radial-gradient(700px 320px at 100% 0%, rgba(99, 102, 241, 0.12), transparent 55%),
          linear-gradient(180deg, #ffffff 0%, #f1f5f9 100%);
        box-shadow: 0 40px 100px rgba(15, 23, 42, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.9);
      }
      #v50led-modal.v50led-light .v50led-m-title {
        background: linear-gradient(90deg, #0f172a, #0891b2 55%, #4f46e5);
        -webkit-background-clip: text; background-clip: text; color: transparent;
      }
      #v50led-modal.v50led-light .v50led-icon-btn { border-color: rgba(15, 23, 42, 0.12); background: rgba(15, 23, 42, 0.04); }
      #v50led-modal.v50led-light .v50led-icon-btn:hover { background: rgba(15, 23, 42, 0.08); color: #0f172a; }
      #v50led-modal.v50led-light .v50led-tab-btn:hover { color: #0f172a; background: rgba(15, 23, 42, 0.05); }
      #v50led-modal.v50led-light .v50led-tab-btn.is-active {
        color: #0e7490; background: rgba(34, 211, 238, 0.14); border-color: rgba(8, 145, 178, 0.34);
        box-shadow: 0 6px 18px rgba(8, 145, 178, 0.1);
      }
      #v50led-modal.v50led-light .v50led-m-body::-webkit-scrollbar-thumb { background: rgba(15, 23, 42, 0.16); }
      #v50led-modal.v50led-light .v50led-preview { background: #eef2f7; border-color: rgba(15, 23, 42, 0.08); }
      #v50led-modal.v50led-light .v50led-preview-meta { color: #475569; }
      #v50led-modal.v50led-light .v50led-preview-meta #v50led-preview-hint { color: rgba(51, 65, 85, 0.55); }
      #v50led-modal.v50led-light .v50led-power-ctl { color: #0e7490; }
      #v50led-modal.v50led-light .v50led-power-ctl.is-off { color: rgba(51, 65, 85, 0.6); }
      #v50led-modal.v50led-light .v50led-sec-title { color: rgba(51, 65, 85, 0.62); }
      #v50led-modal.v50led-light .v50led-mode { border-color: rgba(15, 23, 42, 0.1); background: rgba(255, 255, 255, 0.72); }
      #v50led-modal.v50led-light .v50led-mode:hover { background: #ffffff; border-color: rgba(15, 23, 42, 0.2); }
      #v50led-modal.v50led-light .v50led-mode.is-active {
        border-color: rgba(8, 145, 178, 0.55);
        background: linear-gradient(180deg, rgba(34, 211, 238, 0.16), rgba(34, 211, 238, 0.05));
        box-shadow: 0 0 0 1px rgba(8, 145, 178, 0.18), 0 10px 24px rgba(8, 145, 178, 0.12);
      }
      #v50led-modal.v50led-light .v50led-mode.is-active::after { background: #0891b2; box-shadow: 0 0 8px #0891b2; }
      #v50led-modal.v50led-light .v50led-row-label { color: #334155; }
      #v50led-modal.v50led-light .v50led-val { color: #0e7490; }
      #v50led-modal.v50led-light .v50led-hex { color: rgba(51, 65, 85, 0.72); }
      #v50led-modal.v50led-light .v50led-seg { background: rgba(15, 23, 42, 0.06); border-color: rgba(15, 23, 42, 0.08); }
      #v50led-modal.v50led-light .v50led-seg button:hover { color: #0f172a; }
      #v50led-modal.v50led-light .v50led-seg button.is-active {
        background: rgba(34, 211, 238, 0.18); color: #0e7490;
        box-shadow: inset 0 0 0 1px rgba(8, 145, 178, 0.35);
      }
      #v50led-modal.v50led-light .v50led-num { border-color: rgba(15, 23, 42, 0.14); background: #ffffff; }
      #v50led-modal.v50led-light .v50led-chips button { border-color: rgba(15, 23, 42, 0.12); background: rgba(255, 255, 255, 0.7); }
      #v50led-modal.v50led-light .v50led-chips button:hover { color: #0f172a; border-color: rgba(15, 23, 42, 0.24); }
      #v50led-modal.v50led-light .v50led-chips button.is-active {
        color: #0e7490; border-color: rgba(8, 145, 178, 0.45); background: rgba(34, 211, 238, 0.14);
      }
      #v50led-modal.v50led-light .v50led-switch span { background: rgba(15, 23, 42, 0.18); }
      #v50led-modal.v50led-light .v50led-device-card { border-color: rgba(15, 23, 42, 0.1); background: rgba(255, 255, 255, 0.7); }
      #v50led-modal.v50led-light .v50led-tip { color: rgba(51, 65, 85, 0.6); }
      #v50led-modal.v50led-light .v50led-btn-ghost { background: rgba(15, 23, 42, 0.04); border-color: rgba(15, 23, 42, 0.12); }
      #v50led-modal.v50led-light .v50led-btn-ghost:hover { background: rgba(15, 23, 42, 0.08); }
      #v50led-modal.v50led-light .v50led-m-foot { border-top-color: rgba(15, 23, 42, 0.08); }
      #v50led-modal.v50led-light .v50led-foot-hint { color: rgba(51, 65, 85, 0.6); }
      #v50led-modal.v50led-light .v50led-colorctl input[type="color"] { border-color: rgba(15, 23, 42, 0.16); background: rgba(255, 255, 255, 0.8); }
      #v50led-modal.v50led-light .v50led-swatch { box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.16), 0 2px 6px rgba(15, 23, 42, 0.18); }

      /* ---------------- UTools-Beautifier「扩展」分组内可折叠面板 ---------------- */
      #v50led-ext-panel {
        width: min(1280px, calc(100% - 40px));
        margin: 0 auto 20px;
        flex: 0 0 auto;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 16px;
        background:
          radial-gradient(700px 220px at 6% -30%, rgba(34, 211, 238, 0.12), transparent 60%),
          linear-gradient(180deg, rgba(20, 27, 40, 0.9), rgba(10, 14, 22, 0.94));
        box-shadow: 0 18px 44px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.05);
        color: #e7edf6;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
        box-sizing: border-box;
        overflow: hidden;
      }
      #v50led-ext-panel *, #v50led-ext-panel *::before, #v50led-ext-panel *::after { box-sizing: border-box; }
      .v50led-ext-head {
        display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
        padding: 11px 16px; cursor: pointer; user-select: none; -webkit-user-select: none;
        transition: background 0.15s;
      }
      .v50led-ext-head:hover { background: rgba(255, 255, 255, 0.03); }
      .v50led-ext-badge {
        width: 30px; height: 30px; border-radius: 10px; flex: 0 0 auto;
        display: inline-flex; align-items: center; justify-content: center;
        font-size: 9px; font-weight: 900; letter-spacing: 0.04em; color: #06121c;
        background: linear-gradient(135deg, #67e8f9, #818cf8);
        box-shadow: 0 6px 18px rgba(34, 211, 238, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.5);
      }
      .v50led-ext-title { font-size: 13px; font-weight: 800; letter-spacing: 0.02em; white-space: nowrap; }
      .v50led-ext-status {
        font: 11px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        color: #9fb3c8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 46vw;
      }
      .v50led-ext-spacer { flex: 1 1 auto; }
      .v50led-ext-btn {
        display: inline-flex; align-items: center; justify-content: center;
        min-height: 30px; padding: 0 12px; border-radius: 9px;
        border: 1px solid rgba(255, 255, 255, 0.12);
        background: rgba(255, 255, 255, 0.05); color: #e7edf6;
        font-size: 12px; font-weight: 650; cursor: pointer; font-family: inherit;
        transition: background 0.15s, border-color 0.15s, color 0.15s; white-space: nowrap;
      }
      .v50led-ext-btn:hover { background: rgba(255, 255, 255, 0.1); border-color: rgba(255, 255, 255, 0.2); }
      .v50led-ext-btn.primary {
        border-color: transparent; color: #fff;
        background: linear-gradient(135deg, #22d3ee, #4f46e5);
        box-shadow: 0 8px 20px rgba(34, 211, 238, 0.22);
      }
      .v50led-ext-btn.primary:hover { filter: brightness(1.08); }
      .v50led-ext-toggle {
        display: inline-flex; align-items: center; justify-content: center; gap: 4px;
        min-height: 30px; padding: 0 10px; border-radius: 9px;
        border: 1px solid rgba(34, 211, 238, 0.28);
        background: rgba(34, 211, 238, 0.1); color: #a5f3fc;
        font-size: 12px; font-weight: 650; cursor: pointer; font-family: inherit;
        transition: background 0.15s, border-color 0.15s; white-space: nowrap;
      }
      .v50led-ext-toggle:hover { background: rgba(34, 211, 238, 0.18); border-color: rgba(34, 211, 238, 0.45); }
      .v50led-ext-power {
        display: inline-flex; align-items: center; gap: 7px;
        min-height: 30px; padding: 0 11px 0 7px; border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.12);
        background: rgba(255, 255, 255, 0.05); color: #e7edf6;
        font-size: 12px; font-weight: 650; cursor: pointer; font-family: inherit;
        transition: background 0.15s, border-color 0.15s, color 0.15s; white-space: nowrap;
      }
      .v50led-ext-power:hover { background: rgba(255, 255, 255, 0.1); border-color: rgba(255, 255, 255, 0.2); }
      .v50led-ext-power-track {
        position: relative; width: 28px; height: 16px; border-radius: 999px; flex: 0 0 auto;
        background: rgba(255, 255, 255, 0.18); transition: background 0.18s;
      }
      .v50led-ext-power-knob {
        position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%;
        background: #cbd5e1; transition: transform 0.18s, background 0.18s;
      }
      .v50led-ext-power.is-on {
        border-color: rgba(34, 211, 238, 0.4); background: rgba(34, 211, 238, 0.12); color: #a5f3fc;
      }
      .v50led-ext-power.is-on:hover { background: rgba(34, 211, 238, 0.18); border-color: rgba(34, 211, 238, 0.5); }
      .v50led-ext-power.is-on .v50led-ext-power-track { background: linear-gradient(90deg, #22d3ee, #6366f1); }
      .v50led-ext-power.is-on .v50led-ext-power-knob { transform: translateX(12px); background: #fff; }
      .v50led-ext-power:not(.is-on) {
        border-color: rgba(248, 113, 113, 0.32); background: rgba(248, 113, 113, 0.1); color: #fca5a5;
      }
      .v50led-ext-power:not(.is-on):hover { background: rgba(248, 113, 113, 0.16); border-color: rgba(248, 113, 113, 0.45); }
      .v50led-ext-body {
        display: flex; flex-direction: column; gap: 10px;
        padding: 12px 16px 14px;
        border-top: 1px solid rgba(255, 255, 255, 0.06);
      }
      #v50led-ext-panel.is-collapsed .v50led-ext-body { display: none; }
      #v50led-ext-canvas {
        display: block; width: 100%; height: 74px; border-radius: 12px;
        cursor: pointer; background: #070b12;
      }
      .v50led-ext-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .v50led-ext-label { flex: 0 0 58px; font-size: 11px; color: rgba(226, 234, 246, 0.55); }
      .v50led-ext-chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
      .v50led-ext-chip {
        padding: 5px 11px; border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        background: rgba(255, 255, 255, 0.04); color: rgba(226, 234, 246, 0.72);
        font-size: 12px; line-height: 1.25; cursor: pointer; font-family: inherit;
        transition: background 0.15s, border-color 0.15s, color 0.15s; white-space: nowrap;
      }
      .v50led-ext-chip:hover { color: #fff; border-color: rgba(255, 255, 255, 0.22); }
      .v50led-ext-chip.is-active {
        color: #a5f3fc; border-color: rgba(34, 211, 238, 0.45); background: rgba(34, 211, 238, 0.14);
      }
      .v50led-ext-color {
        width: 30px; height: 30px; padding: 2px; border-radius: 9px;
        border: 1px solid rgba(255, 255, 255, 0.16); background: rgba(255, 255, 255, 0.05);
        cursor: pointer;
      }
      .v50led-ext-slider {
        display: inline-flex; align-items: center; gap: 6px;
        font-size: 11px; color: rgba(226, 234, 246, 0.55);
      }
      .v50led-ext-slider input[type="range"] {
        width: 96px; height: 4px; border-radius: 99px; cursor: pointer;
        -webkit-appearance: none; appearance: none; outline: none;
        background: linear-gradient(90deg, rgba(34, 211, 238, 0.65), rgba(99, 102, 241, 0.65));
      }
      .v50led-ext-slider input[type="range"]::-webkit-slider-thumb {
        -webkit-appearance: none; appearance: none;
        width: 14px; height: 14px; border-radius: 50%;
        background: #fff; border: 3px solid #22d3ee; box-shadow: 0 0 10px rgba(34, 211, 238, 0.55);
      }
      .v50led-ext-slider input[type="range"]::-moz-range-thumb {
        width: 10px; height: 10px; border-radius: 50%;
        background: #fff; border: 3px solid #22d3ee;
      }
      .v50led-ext-val {
        min-width: 38px; font: 11px/1 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        color: #a5f3fc;
      }
      .v50led-ext-hint { font-size: 11px; color: rgba(226, 234, 246, 0.42); line-height: 1.5; }

      html.kn-theme-light #v50led-ext-panel {
        border-color: rgba(15, 23, 42, 0.08);
        background:
          radial-gradient(700px 220px at 6% -30%, rgba(34, 211, 238, 0.1), transparent 60%),
          linear-gradient(180deg, #ffffff 0%, #f1f5f9 100%);
        box-shadow: 0 18px 44px rgba(15, 23, 42, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.9);
        color: #1e293b;
      }
      html.kn-theme-light #v50led-ext-panel .v50led-ext-head:hover { background: rgba(15, 23, 42, 0.03); }
      html.kn-theme-light #v50led-ext-panel .v50led-ext-status { color: #475569; }
      html.kn-theme-light #v50led-ext-panel .v50led-ext-btn {
        border-color: rgba(15, 23, 42, 0.12); background: rgba(15, 23, 42, 0.04); color: #1e293b;
      }
      html.kn-theme-light #v50led-ext-panel .v50led-ext-btn:hover { background: rgba(15, 23, 42, 0.08); border-color: rgba(15, 23, 42, 0.2); }
      html.kn-theme-light #v50led-ext-panel .v50led-ext-btn.primary { border-color: transparent; color: #fff; background: linear-gradient(135deg, #22d3ee, #4f46e5); }
      html.kn-theme-light #v50led-ext-panel .v50led-ext-toggle {
        border-color: rgba(8, 145, 178, 0.34); background: rgba(34, 211, 238, 0.14); color: #0e7490;
      }
      html.kn-theme-light #v50led-ext-panel .v50led-ext-power {
        border-color: rgba(15, 23, 42, 0.12); background: rgba(15, 23, 42, 0.04); color: #1e293b;
      }
      html.kn-theme-light #v50led-ext-panel .v50led-ext-power:hover { background: rgba(15, 23, 42, 0.08); border-color: rgba(15, 23, 42, 0.2); }
      html.kn-theme-light #v50led-ext-panel .v50led-ext-power-track { background: rgba(15, 23, 42, 0.2); }
      html.kn-theme-light #v50led-ext-panel .v50led-ext-power.is-on {
        border-color: rgba(8, 145, 178, 0.4); background: rgba(34, 211, 238, 0.14); color: #0e7490;
      }
      html.kn-theme-light #v50led-ext-panel .v50led-ext-power:not(.is-on) {
        border-color: rgba(220, 38, 38, 0.32); background: rgba(220, 38, 38, 0.08); color: #b91c1c;
      }
      html.kn-theme-light #v50led-ext-panel .v50led-ext-body { border-top-color: rgba(15, 23, 42, 0.08); }
      html.kn-theme-light #v50led-ext-panel .v50led-ext-label { color: rgba(51, 65, 85, 0.62); }
      html.kn-theme-light #v50led-ext-panel .v50led-ext-chip {
        border-color: rgba(15, 23, 42, 0.12); background: rgba(255, 255, 255, 0.7); color: #334155;
      }
      html.kn-theme-light #v50led-ext-panel .v50led-ext-chip:hover { color: #0f172a; border-color: rgba(15, 23, 42, 0.24); }
      html.kn-theme-light #v50led-ext-panel .v50led-ext-chip.is-active {
        color: #0e7490; border-color: rgba(8, 145, 178, 0.45); background: rgba(34, 211, 238, 0.14);
      }
      html.kn-theme-light #v50led-ext-panel .v50led-ext-color { border-color: rgba(15, 23, 42, 0.16); background: #fff; }
      html.kn-theme-light #v50led-ext-panel .v50led-ext-slider { color: rgba(51, 65, 85, 0.7); }
      html.kn-theme-light #v50led-ext-panel .v50led-ext-val { color: #0e7490; }
      html.kn-theme-light #v50led-ext-panel .v50led-ext-hint { color: rgba(51, 65, 85, 0.55); }

      @media (max-width: 760px) {
        #v50led-ext-panel { width: calc(100% - 24px); margin-bottom: 14px; }
        .v50led-ext-head { padding: 10px 12px; gap: 8px; }
        .v50led-ext-status { max-width: 100%; flex: 1 1 100%; order: 5; }
        .v50led-ext-body { padding: 10px 12px 12px; }
        #v50led-ext-canvas { height: 60px; }
        .v50led-ext-label { flex-basis: 100%; }
      }

      @media (max-width: 640px) {
        .v50led-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .v50led-m-head { padding: 14px 14px 10px; }
        .v50led-m-tabs { padding: 0 14px 10px; }
        .v50led-m-body { padding: 0 14px 4px; }
        .v50led-m-foot { padding: 10px 14px 14px; }
        .v50led-row { flex-wrap: wrap; }
        .v50led-row-label { flex-basis: 100%; }
        .v50led-hw-map-grid { margin-left: 0; grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .v50led-m-sub { display: none; }
      }
    `;
    document.head.appendChild(style);
  }

  // 统一挂载容器：部分设备安装了 ufitools-aura 等插件，会用
  // `html.aura2-on body > :not(.a2-shell):not(.a2-portal){display:none!important}`
  // 隐藏 body 的其他直接子节点；这里挂到带 a2-portal 类的零尺寸容器里避免被隐藏。
  function getPortal() {
    let p = document.getElementById(PORTAL_ID);
    if (!p) {
      p = document.createElement('div');
      p.id = PORTAL_ID;
      p.className = 'a2-portal';
      document.body.appendChild(p);
    }
    return p;
  }

  // ============================================================
  // 9. 悬浮灯条
  // ============================================================
  function buildWidget() {
    const el = document.createElement('div');
    el.id = WIDGET_ID;
    el.className = 'v50led-widget v50led-size-md';
    el.innerHTML =
      '<div class="v50led-w-head" id="v50led-drag">' +
        '<span class="v50led-w-dot" id="v50led-live-dot"></span>' +
        '<span class="v50led-w-title">V50-LED</span>' +
        '<span class="v50led-w-sub" id="v50led-w-mode">流水灯</span>' +
        '<span class="v50led-w-spacer"></span>' +
        '<button type="button" class="v50led-w-btn v50led-w-power is-on" data-wact="power" id="v50led-w-power" title="关闭 LED" aria-label="LED 开关" aria-pressed="true">' + POWER_SVG + '</button>' +
        '<button type="button" class="v50led-w-btn" data-wact="open" title="打开控制面板">⚙</button>' +
        '<button type="button" class="v50led-w-btn" data-wact="hide" title="隐藏悬浮灯条">✕</button>' +
      '</div>' +
      '<canvas id="v50led-w-canvas"></canvas>' +
      '<div class="v50led-w-label" id="v50led-w-label"></div>';
    getPortal().appendChild(el);

    widget = el;
    widgetCanvas = el.querySelector('#v50led-w-canvas');
    widgetCanvas.addEventListener('click', (e) => {
      const idx = ledIndexAt(widgetCanvas, e.clientX, e.clientY);
      if (idx < 0) return;
      if (!modalOpen) openModal();
      setTimeout(() => openLedPopup(idx, previewCanvas), 60);
    });
    wLabelEl = el.querySelector('#v50led-w-label');
    wModeEl = el.querySelector('#v50led-w-mode');
    liveDot = el.querySelector('#v50led-live-dot');
    wPowerBtn = el.querySelector('#v50led-w-power');

    // 拖动
    const head = el.querySelector('#v50led-drag');
    head.addEventListener('pointerdown', (e) => {
      if (e.target && e.target.closest && e.target.closest('button')) return;
      const rect = el.getBoundingClientRect();
      dragState = { id: e.pointerId, dx: e.clientX - rect.left, dy: e.clientY - rect.top };
      try { head.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    });
    head.addEventListener('pointermove', (e) => {
      if (!dragState || e.pointerId !== dragState.id) return;
      const w = el.offsetWidth, h = el.offsetHeight;
      const x = clamp(e.clientX - dragState.dx, 6, Math.max(6, window.innerWidth - w - 6));
      const y = clamp(e.clientY - dragState.dy, 6, Math.max(6, window.innerHeight - h - 6));
      el.style.left = x + 'px';
      el.style.top = y + 'px';
    });
    const endDrag = () => {
      if (!dragState) return;
      dragState = null;
      const rect = el.getBoundingClientRect();
      cfg.widget.x = Math.round(rect.left);
      cfg.widget.y = Math.round(rect.top);
      saveConfig();
    };
    head.addEventListener('pointerup', endDrag);
    head.addEventListener('pointercancel', endDrag);
    head.addEventListener('dblclick', (e) => {
      if (e.target && e.target.closest && e.target.closest('button')) return;
      openModal();
    });

    // 头部按钮
    el.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-wact]') : null;
      if (!btn) return;
      const act = btn.getAttribute('data-wact');
      if (act === 'open') openModal();
      if (act === 'power') { toggleLedPower(); return; }
      if (act === 'hide') {
        cfg.enabled = false;
        persistNow();
        applyWidgetStyle();
        if (modalOpen) syncControls();
        updateLabels();
        toast('已隐藏悬浮灯条，可在「V50-LED 灯效」面板或扩展分组中重新开启', 'green');
      }
    });
    syncTheme();
  }

  function isWidgetVisible() {
    return !!(widget && cfg.enabled && widget.style.display !== 'none');
  }

  function placeWidget() {
    if (!widget) return;
    const w = widget.offsetWidth || 360;
    const h = widget.offsetHeight || 110;
    const vw = window.innerWidth, vh = window.innerHeight;
    let x = cfg.widget.x, y = cfg.widget.y;
    if (x === null || x === undefined || y === null || y === undefined) {
      x = vw - w - 18;
      y = vh - h - 18;
    }
    x = clamp(Number(x) || 0, 6, Math.max(6, vw - w - 6));
    y = clamp(Number(y) || 0, 6, Math.max(6, vh - h - 6));
    widget.style.left = Math.round(x) + 'px';
    widget.style.top = Math.round(y) + 'px';
  }

  function applyWidgetStyle() {
    if (!widget) return;
    widget.style.display = cfg.enabled ? 'flex' : 'none';
    widget.classList.remove('v50led-size-sm', 'v50led-size-md', 'v50led-size-lg');
    const size = ['sm', 'md', 'lg'].indexOf(cfg.widget.size) !== -1 ? cfg.widget.size : 'md';
    widget.classList.add('v50led-size-' + size);
    widget.style.opacity = String(clamp(Number(cfg.widget.opacity) || 1, 0.4, 1));
    if (cfg.enabled) placeWidget();
    updateExtPanel();
  }

  function toggleWidgetVisible() {
    cfg.enabled = !cfg.enabled;
    persistNow();
    applyWidgetStyle();
    if (modalOpen) syncControls();
    updateLabels();
  }

  // LED 总开关：关闭后灯珠全部熄灭（灯条保留），重新点亮时恢复之前的灯效 / 内容
  function setLedOn(on, opts) {
    const next = !!on;
    if (cfg.ledOn === next) return;
    cfg.ledOn = next;
    if (next && cfg.effect === 'off') {
      cfg.effect = (cfg.lastEffect && cfg.lastEffect !== 'off') ? cfg.lastEffect : 'flow';
    }
    persistNow();
    applyWidgetStyle();
    syncControls();
    updateLabels();
    pushHwLed(computeLeds(nowSec()), true);
    syncDaemonFrames(false);
    if (next) poll();
    if (!opts || !opts.silent) toast(next ? 'LED 已开启' : 'LED 已关闭', 'green');
  }

  function toggleLedPower() {
    setLedOn(!cfg.ledOn);
  }

  // ============================================================
  // 10. 控制面板
  // ============================================================
  function swatchHtml(target, presets) {
    return presets.map((c) =>
      '<button type="button" class="v50led-swatch" data-swatch-for="' + target + '" data-swatch="' + c + '" style="--c:' + c + '" title="' + c + '"></button>'
    ).join('');
  }

  function buildModal() {
    const el = document.createElement('div');
    el.id = MODAL_ID;
    el.innerHTML =
      '<div class="v50led-modal" role="dialog" aria-modal="true" aria-label="V50-LED 灯效控制台">' +
        '<div class="v50led-m-head">' +
          '<div class="v50led-m-titlewrap">' +
            '<div class="v50led-m-badge">LED</div>' +
            '<div style="min-width:0">' +
              '<div class="v50led-m-title">V50-LED 灯效控制台</div>' +
              '<div class="v50led-m-sub">自定义灯效状态与实时数据进度条 · 更改即时生效并自动保存</div>' +
            '</div>' +
          '</div>' +
          '<button type="button" class="v50led-icon-btn" data-act="close" aria-label="关闭">✕</button>' +
        '</div>' +
        '<div class="v50led-m-tabs">' +
          '<button type="button" class="v50led-tab-btn is-active" data-tab="effect">灯效</button>' +
          '<button type="button" class="v50led-tab-btn" data-tab="content">显示内容</button>' +
          '<button type="button" class="v50led-tab-btn" data-tab="settings">悬浮窗与设备</button>' +
        '</div>' +
        '<div class="v50led-m-body">' +
          '<div class="v50led-preview">' +
            '<canvas id="v50led-preview-canvas" title="点击任意灯珠单独调色 / 亮度"></canvas>' +
            '<div class="v50led-preview-meta">' +
              '<span id="v50led-preview-label">流水灯 · 6 灯珠</span>' +
              '<span class="v50led-preview-tools">' +
                '<span id="v50led-preview-hint">实时预览</span>' +
                '<label class="v50led-power-ctl" id="v50led-power-ctl" title="LED 开关：关闭后灯带熄灭（灯条保留，可随时重新点亮）">' +
                  '<span id="v50led-power-text">LED 开</span>' +
                  '<span class="v50led-switch v50led-switch-sm"><input type="checkbox" data-bind="ledOn" aria-label="LED 开关"><span></span></span>' +
                '</label>' +
              '</span>' +
            '</div>' +
          '</div>' +

          // ---------------- 灯效 ----------------
          '<section class="v50led-pane is-active" data-pane="effect">' +
            '<div class="v50led-sec-title">灯效模式</div>' +
            '<div class="v50led-grid" id="v50led-effect-grid">' +
              EFFECTS.map((e) =>
                '<button type="button" class="v50led-mode" data-effect="' + e.id + '">' +
                  '<span class="v50led-mode-name">' + e.name + '</span>' +
                  '<span class="v50led-mode-desc">' + e.desc + '</span>' +
                '</button>'
              ).join('') +
            '</div>' +
            '<div class="v50led-sec-title">颜色</div>' +
            '<div class="v50led-row">' +
              '<div class="v50led-row-label">主色</div>' +
              '<div class="v50led-colorctl">' +
                '<input type="color" data-bind="color" aria-label="主色">' +
                '<span class="v50led-hex" id="v50led-color-hex">#22d3ee</span>' +
                '<div class="v50led-swatches">' + swatchHtml('color', COLOR_PRESETS) + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="v50led-row">' +
              '<div class="v50led-row-label">副色</div>' +
              '<div class="v50led-colorctl">' +
                '<input type="color" data-bind="color2" aria-label="副色">' +
                '<span class="v50led-hex" id="v50led-color2-hex">#f472b6</span>' +
                '<div class="v50led-swatches">' + swatchHtml('color2', COLOR_PRESETS) + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="v50led-sec-title">亮度与速度</div>' +
            '<div class="v50led-row">' +
              '<div class="v50led-row-label">亮度</div>' +
              '<input type="range" min="15" max="100" step="1" data-bind="brightnessPct" aria-label="亮度">' +
              '<span class="v50led-val" data-val="brightnessPct">90%</span>' +
            '</div>' +
            '<div class="v50led-row">' +
              '<div class="v50led-row-label">速度</div>' +
              '<input type="range" min="25" max="300" step="5" data-bind="speedPct" aria-label="速度">' +
              '<span class="v50led-val" data-val="speedPct">1.00×</span>' +
            '</div>' +
            '<div class="v50led-sec-title">逐颗独立控制</div>' +
            '<div class="v50led-tip" style="margin-top:0">点击上方预览灯带（或悬浮灯带）上的任意一颗 LED，弹出<b>色盘 + 亮度条</b>单独设置该颗灯的颜色 / 亮度 / 开关；修改后自动进入「逐颗自定义」灯效。</div>' +
            '<div class="v50led-row" style="margin-top:8px">' +
              '<div class="v50led-row-label">第 5 颗屏蔽</div>' +
              '<label class="v50led-switch"><input type="checkbox" data-bind="maskL5" aria-label="第 5 颗非白色时屏蔽"><span></span></label>' +
              '<span class="v50led-tip" style="margin-top:0">L5 只有白色通道（CH8）：目标颜色非白色时自动屏蔽，避免串色</span>' +
            '</div>' +
            '<div class="v50led-tip">V50 固定 6 颗 LED：L5 只有 1 路白色芯片（通道 8），L1–L4、L6 为 RGB。</div>' +
          '</section>' +

          // ---------------- 显示内容 ----------------
          '<section class="v50led-pane" data-pane="content">' +
            '<div class="v50led-sec-title">显示内容</div>' +
            '<div class="v50led-grid" id="v50led-content-grid">' +
              CONTENTS.map((c) =>
                '<button type="button" class="v50led-mode" data-content="' + c.id + '">' +
                  '<span class="v50led-mode-name">' + c.name + '</span>' +
                  '<span class="v50led-mode-desc">' + c.desc + '</span>' +
                '</button>'
              ).join('') +
            '</div>' +

            '<div data-show="speed">' +
              '<div class="v50led-sec-title">网速设置</div>' +
              '<div class="v50led-row">' +
                '<div class="v50led-row-label">数据源</div>' +
                '<div class="v50led-seg">' +
                  '<button type="button" data-speed-source="rx">下行</button>' +
                  '<button type="button" data-speed-source="tx">上行</button>' +
                  '<button type="button" data-speed-source="both">双向</button>' +
                '</div>' +
              '</div>' +
              '<div class="v50led-row">' +
                '<div class="v50led-row-label">满格速度</div>' +
                '<input type="number" min="1" max="5000" step="1" class="v50led-num" data-bind="speedMax" aria-label="满格速度">' +
                '<span class="v50led-unit">Mbps</span>' +
                '<div class="v50led-chips">' +
                  SPEED_PRESETS.map((v) => '<button type="button" data-speedmax="' + v + '">' + v + '</button>').join('') +
                '</div>' +
              '</div>' +
            '</div>' +

            '<div data-show="signal">' +
              '<div class="v50led-sec-title">信号设置</div>' +
              '<div class="v50led-row">' +
                '<div class="v50led-row-label">数据来源</div>' +
                '<div class="v50led-seg">' +
                  '<button type="button" data-signal-source="auto">自动</button>' +
                  '<button type="button" data-signal-source="rsrp">RSRP</button>' +
                  '<button type="button" data-signal-source="bars">信号格</button>' +
                '</div>' +
              '</div>' +
            '</div>' +

            '<div data-show="temp">' +
              '<div class="v50led-sec-title">温度设置</div>' +
              '<div class="v50led-row">' +
                '<div class="v50led-row-label">满格温度</div>' +
                '<input type="number" min="40" max="120" step="1" class="v50led-num" data-bind="tempMaxRange" aria-label="满格温度">' +
                '<span class="v50led-unit">℃</span>' +
              '</div>' +
              '<div class="v50led-tip">温度进度条读取设备 CPU 温度（30℃ ~ 满格温度 映射点亮比例），填充颜色随温控阈值变为白 / 蓝 / 红。</div>' +
            '</div>' +

            '<div data-show="speed signal clock temp">' +
              '<div class="v50led-sec-title">进度条颜色</div>' +
              '<div class="v50led-row">' +
                '<div class="v50led-row-label">进度渐变</div>' +
                '<div class="v50led-colorctl">' +
                  '<input type="color" data-bind="progressColor" aria-label="进度起始色">' +
                  '<span class="v50led-hex" id="v50led-progress-hex">#22d3ee</span>' +
                  '<span style="color:rgba(226,234,246,.3)">→</span>' +
                  '<input type="color" data-bind="progressColor2" aria-label="进度结束色">' +
                  '<span class="v50led-hex" id="v50led-progress2-hex">#6366f1</span>' +
                  '<div class="v50led-swatches">' + swatchHtml('progressColor', COLOR_PRESETS) + '</div>' +
                '</div>' +
              '</div>' +
              '<div class="v50led-row">' +
                '<div class="v50led-row-label">未填充底色</div>' +
                '<div class="v50led-colorctl">' +
                  '<input type="color" data-bind="trackColor" aria-label="未填充底色">' +
                  '<span class="v50led-hex" id="v50led-track-hex">#1e293b</span>' +
                  '<div class="v50led-swatches">' + swatchHtml('trackColor', TRACK_PRESETS) + '</div>' +
                '</div>' +
              '</div>' +
              '<div class="v50led-row">' +
                '<div class="v50led-row-label">数值标签</div>' +
                '<label class="v50led-switch"><input type="checkbox" data-bind="showLabel"><span></span></label>' +
                '<span class="v50led-tip" style="margin-top:0">在灯条下方显示实时数值</span>' +
              '</div>' +
            '</div>' +
          '</section>' +

          // ---------------- 悬浮窗与设备 ----------------
          '<section class="v50led-pane" data-pane="settings">' +
            '<div class="v50led-sec-title">悬浮灯条</div>' +
            '<div class="v50led-row">' +
              '<div class="v50led-row-label">显示灯条</div>' +
              '<label class="v50led-switch"><input type="checkbox" data-bind="enabled"><span></span></label>' +
              '<span class="v50led-tip" style="margin-top:0">关闭后隐藏整个悬浮灯条（LED 开关只熄灭灯珠，不隐藏灯条）</span>' +
            '</div>' +
            '<div class="v50led-row">' +
              '<div class="v50led-row-label">尺寸</div>' +
              '<div class="v50led-seg">' +
                '<button type="button" data-size="sm">小</button>' +
                '<button type="button" data-size="md">中</button>' +
                '<button type="button" data-size="lg">大</button>' +
              '</div>' +
            '</div>' +
            '<div class="v50led-row">' +
              '<div class="v50led-row-label">透明度</div>' +
              '<input type="range" min="40" max="100" step="5" data-bind="opacityPct" aria-label="透明度">' +
              '<span class="v50led-val" data-val="opacityPct">100%</span>' +
            '</div>' +
            '<div class="v50led-row">' +
              '<div class="v50led-row-label">快速定位</div>' +
              '<div class="v50led-seg">' +
                '<button type="button" data-pos="tl">左上</button>' +
                '<button type="button" data-pos="tr">右上</button>' +
                '<button type="button" data-pos="bl">左下</button>' +
                '<button type="button" data-pos="br">右下</button>' +
              '</div>' +
            '</div>' +
            '<div class="v50led-tip">按住灯条标题栏可拖动到任意位置，位置会自动记忆；双击标题栏也可打开本面板。</div>' +

            '<div class="v50led-sec-title">温度控制（温控灯效）</div>' +
            '<div class="v50led-device-card">' +
              '<div style="min-width:0">' +
                '<div class="v50led-device-name">设备温度 <span class="v50led-hw-tag" id="v50led-temp-badge">--℃</span></div>' +
                '<div class="v50led-device-desc" id="v50led-temp-desc">等待温度数据…</div>' +
                '<div class="v50led-device-desc" id="v50led-temp-zones"></div>' +
              '</div>' +
              '<button type="button" class="v50led-btn v50led-btn-ghost" data-act="refresh-temp" id="v50led-temp-btn">刷新温度</button>' +
            '</div>' +
            '<div class="v50led-row">' +
              '<div class="v50led-row-label">温控灯效</div>' +
              '<label class="v50led-switch"><input type="checkbox" data-bind="tempControl" aria-label="温控灯效"><span></span></label>' +
              '<span class="v50led-tip" style="margin-top:0">设备温度改变时「温控」灯效与温度进度条颜色随之改变</span>' +
            '</div>' +
            '<div class="v50led-row">' +
              '<div class="v50led-row-label">低温阈值</div>' +
              '<input type="range" min="20" max="80" step="1" data-bind="tempLow" aria-label="低温阈值">' +
              '<span class="v50led-val" data-val="tempLow">50℃</span>' +
            '</div>' +
            '<div class="v50led-row">' +
              '<div class="v50led-row-label">高温阈值</div>' +
              '<input type="range" min="30" max="110" step="1" data-bind="tempHigh" aria-label="高温阈值">' +
              '<span class="v50led-val" data-val="tempHigh">70℃</span>' +
            '</div>' +
            '<div class="v50led-row">' +
              '<div class="v50led-row-label">温度颜色</div>' +
              '<div class="v50led-colorctl">' +
                '<span class="v50led-tip" style="margin:0">≤低温</span>' +
                '<input type="color" data-bind="tempColorLow" aria-label="低温色">' +
                '<span class="v50led-tip" style="margin:0">中温</span>' +
                '<input type="color" data-bind="tempColorMid" aria-label="中温色">' +
                '<span class="v50led-tip" style="margin:0">高温</span>' +
                '<input type="color" data-bind="tempColorHigh" aria-label="高温色">' +
              '</div>' +
            '</div>' +
            '<div class="v50led-row">' +
              '<div class="v50led-row-label">温度闪烁</div>' +
              '<label class="v50led-switch"><input type="checkbox" data-bind="tempBlink" aria-label="温度闪烁"><span></span></label>' +
              '<input type="range" min="0.2" max="2" step="0.1" data-bind="tempBlinkSec" aria-label="闪烁间隔">' +
              '<span class="v50led-val" data-val="tempBlinkSec">0.5s</span>' +
            '</div>' +
            '<div class="v50led-tip">每 5 秒读取设备温度：≤低温阈值显示低温色（默认白），低温~高温之间显示中温色（默认蓝），>高温阈值显示高温色（默认红）；开启闪烁后按间隔亮灭（参考 V50 温控指示灯）。温度来源优先 /api/baseDeviceInfo，其次设备接口与 root shell 热区。</div>' +

            '<div class="v50led-sec-title">真机 LED 逐颗独立控制</div>' +
            '<div class="v50led-device-card">' +
              '<div style="min-width:0">' +
                '<div class="v50led-device-name">V50 物理 LED 灯效 <span class="v50led-hw-tag" id="v50led-hw-badge">虚拟灯带</span></div>' +
                '<div class="v50led-device-desc" id="v50led-hw-desc">点击「探测并接管」让 6 颗真机 LED 逐颗跟随灯效 / 网速 / 信号变化</div>' +
                '<div class="v50led-device-desc" id="v50led-hw-map">LED 映射：未探测</div>' +
              '</div>' +
              '<button type="button" class="v50led-btn v50led-btn-ghost" data-act="probe-hw-led" id="v50led-hw-btn">探测并接管真机 LED</button>' +
            '</div>' +
            '<div class="v50led-row">' +
              '<div class="v50led-row-label">真机 LED 接管</div>' +
              '<label class="v50led-switch"><input type="checkbox" data-bind="hwLed" aria-label="真机 LED 接管"><span></span></label>' +
            '</div>' +
            '<div class="v50led-row">' +
              '<div class="v50led-row-label">驱动方式</div>' +
              '<div class="v50led-seg" id="v50led-hw-backend-seg">' +
                '<button type="button" data-hw-backend="i2c">AW9523B 逐通道</button>' +
                '<button type="button" data-hw-backend="sysfs">sysfs 分组兼容</button>' +
              '</div>' +
            '</div>' +
            '<div class="v50led-row">' +
              '<div class="v50led-row-label">灯珠电流上限</div>' +
              '<input type="range" min="32" max="255" step="1" data-bind="hwDimMax" aria-label="灯珠电流上限">' +
              '<span class="v50led-val" data-val="hwDimMax">220</span>' +
            '</div>' +
            '<div class="v50led-row">' +
              '<div class="v50led-row-label">通道映射</div>' +
              '<div class="v50led-seg">' +
                '<button type="button" data-act="hw-map-real">实测映射（默认）</button>' +
                '<button type="button" data-act="hw-map-single">白色单通道逐颗</button>' +
              '</div>' +
            '</div>' +
            '<div class="v50led-hw-map-grid" id="v50led-hw-map-grid"></div>' +
            '<div class="v50led-row">' +
              '<div class="v50led-row-label">通道校准</div>' +
              '<div class="v50led-inline-btns">' +
                '<button type="button" class="v50led-btn v50led-btn-ghost" data-act="hw-cal" id="v50led-hw-cal-btn">逐通道扫光校准</button>' +
                '<button type="button" class="v50led-btn v50led-btn-ghost" data-act="refresh-hw-led">重新探测</button>' +
              '</div>' +
            '</div>' +
            '<div class="v50led-device-desc" id="v50led-hw-cal">真机实测：16 路 = 6 白 + 5 红 + 5 蓝（无绿色芯片，绿色以白光近似）；L1=[0,1,2] L2=[3,12,13] L3=[4,14,15] L4=[5,6,7] L5=[8]（仅白） L6=[9,10,11]</div>' +
            '<div class="v50led-tip">需 UFI-TOOLS「高级功能」root shell 支持；默认经 AW9523B I2C（0x20–0x2F）逐颗独立驱动 6 颗 LED，通道颜色按真机实测（白 0,3,5,8,9,14 / 红 2,4,7,11,13 / 蓝 1,6,10,12,15）。映射格式为每个灯珠对应的通道编号（0–15，逗号分隔）。接管前保存寄存器与 sysfs，释放后自动恢复。</div>' +

            '<div class="v50led-sec-title">设备物理指示灯</div>' +
            '<div class="v50led-device-card">' +
              '<div style="min-width:0">' +
                '<div class="v50led-device-name">V50 状态指示灯（NET1 / NET2 / WIFI）</div>' +
                '<div class="v50led-device-desc" id="v50led-indicator-desc">正在读取设备状态…</div>' +
              '</div>' +
              '<button type="button" class="v50led-btn v50led-btn-ghost" data-act="toggle-indicator" id="v50led-indicator-btn">切换</button>' +
            '</div>' +
            '<div class="v50led-tip">该开关走官方接口 INDICATOR_LIGHT_SETTING（整体开 / 关）；接管真机 LED 期间由上方硬件驱动直接控制各通道，建议先释放接管再使用此开关。</div>' +

            '<div class="v50led-sec-title">数据</div>' +
            '<div class="v50led-row">' +
              '<div class="v50led-row-label">操作</div>' +
              '<div class="v50led-inline-btns">' +
                '<button type="button" class="v50led-btn v50led-btn-ghost" data-act="refresh-data">立即刷新数据</button>' +
                '<button type="button" class="v50led-btn v50led-btn-ghost" data-act="reset">恢复默认配置</button>' +
              '</div>' +
            '</div>' +
            '<div class="v50led-tip">插件版本 v' + VERSION + ' · 配置自动保存在浏览器 localStorage（' + CONFIG_KEY + '）</div>' +
          '</section>' +
        '</div>' +
        '<div class="v50led-m-foot">' +
          '<span class="v50led-foot-hint">配置自动保存在浏览器本地，刷新页面后仍然生效</span>' +
          '<button type="button" class="v50led-btn v50led-btn-primary" data-act="close">完成</button>' +
        '</div>' +
      '</div>';

    getPortal().appendChild(el);
    modal = el;
    previewCanvas = el.querySelector('#v50led-preview-canvas');
    previewCanvas.addEventListener('click', (e) => {
      const idx = ledIndexAt(previewCanvas, e.clientX, e.clientY);
      if (idx >= 0) openLedPopup(idx, previewCanvas);
      else closeLedPopup();
    });
    previewLabelEl = el.querySelector('#v50led-preview-label');
    previewHintEl = el.querySelector('#v50led-preview-hint');

    // 点击遮罩关闭
    el.addEventListener('mousedown', (e) => {
      if (e.target === el) closeModal();
    });

    // 点击事件委托
    el.addEventListener('click', (e) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      const hit = (sel) => t.closest(sel);

      const tabBtn = hit('[data-tab]');
      if (tabBtn) { switchTab(tabBtn.getAttribute('data-tab')); return; }

      const actBtn = hit('[data-act]');
      if (actBtn) { handleAction(actBtn.getAttribute('data-act')); return; }

      const effBtn = hit('[data-effect]');
      if (effBtn) {
        const eff = effBtn.getAttribute('data-effect');
        cfg.effect = eff;
        if (eff === 'off') {
          cfg.ledOn = false;
        } else {
          cfg.ledOn = true;
          cfg.lastEffect = eff;
        }
        if (cfg.content !== 'effect') cfg.content = 'effect';
        afterChange();
        return;
      }

      const conBtn = hit('[data-content]');
      if (conBtn) { cfg.content = conBtn.getAttribute('data-content'); cfg.ledOn = true; afterChange(); return; }

      const sizeBtn = hit('[data-size]');
      if (sizeBtn) { cfg.widget.size = sizeBtn.getAttribute('data-size'); afterChange(); return; }

      const ssBtn = hit('[data-speed-source]');
      if (ssBtn) { cfg.speedSource = ssBtn.getAttribute('data-speed-source'); afterChange(); return; }

      const sgBtn = hit('[data-signal-source]');
      if (sgBtn) { cfg.signalSource = sgBtn.getAttribute('data-signal-source'); afterChange(); return; }

      const smBtn = hit('[data-speedmax]');
      if (smBtn) { cfg.speedMax = Number(smBtn.getAttribute('data-speedmax')) || 100; syncControls(); afterChange(); return; }

      const swBtn = hit('[data-swatch-for]');
      if (swBtn) {
        const key = swBtn.getAttribute('data-swatch-for');
        cfg[key] = swBtn.getAttribute('data-swatch');
        syncControls();
        afterChange();
        return;
      }

      const posBtn = hit('[data-pos]');
      if (posBtn) { placePreset(posBtn.getAttribute('data-pos')); return; }

      const backendBtn = hit('[data-hw-backend]');
      if (backendBtn) {
        cfg.hwBackend = backendBtn.getAttribute('data-hw-backend') === 'sysfs' ? 'sysfs' : 'i2c';
        saveConfig();
        syncControls();
        if (cfg.hwLed) acquireHwLed(false);
        else releaseHwLed(false);
        return;
      }
    });

    // 输入事件委托
    el.addEventListener('input', (e) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      const bind = t.getAttribute && t.getAttribute('data-bind');
      if (bind) applyBind(bind, t);
    });
    el.addEventListener('change', (e) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      if (t.getAttribute && t.getAttribute('data-hw-map-input') !== null) {
        const idx = Number(t.getAttribute('data-hw-map-input'));
        const raw = String(t.value || '').split(/[,\s]+/).map((v) => Number(v))
          .filter((v) => Number.isInteger(v) && v >= 0 && v < AW_DIM_COUNT);
        const map = normalizeHwChannelMap(cfg.hwChannelMap).map((g) => g.slice());
        if (idx >= 0 && idx < LED_COUNT && raw.length) {
          map[idx] = Array.from(new Set(raw));
          const used = new Set();
          map.forEach((g) => g.forEach((ch) => used.add(ch)));
          if (used.size >= LED_COUNT) {
            cfg.hwChannelMap = map;
            saveConfig();
            hw.lastCmd = '';
            updateHwLedUI();
            pushHwLed(computeLeds(nowSec()), true);
          } else {
            toast('6 颗 LED 至少需占用 6 个不同通道', 'red');
            syncHwMapUI();
          }
        } else {
          toast('请填写 0–15 的通道编号（逗号分隔）', 'red');
          syncHwMapUI();
        }
      }
    });
    syncTheme();
  }

  function switchTab(name) {
    if (!modal) return;
    Array.prototype.slice.call(modal.querySelectorAll('[data-tab]')).forEach((b) => {
      b.classList.toggle('is-active', b.getAttribute('data-tab') === name);
    });
    Array.prototype.slice.call(modal.querySelectorAll('[data-pane]')).forEach((p) => {
      p.classList.toggle('is-active', p.getAttribute('data-pane') === name);
    });
  }

  function afterChange() {
    saveConfig();
    applyWidgetStyle();
    syncControls();
    updateLabels();
    syncDaemonFrames(false);
    if (modalOpen) poll();
  }

  function handleAction(act) {
    if (act === 'close') { closeModal(); return; }
    if (act === 'reset') {
      resetConfig();
      return;
    }
    if (act === 'refresh-data') {
      poll(true).then(() => {
        toast(runtime.available ? '数据已刷新' : '未获取到设备数据，请确认已登录 UFI-TOOLS', runtime.available ? 'green' : 'red');
      });
      return;
    }
    if (act === 'toggle-indicator') { toggleIndicator(); return; }
    if (act === 'probe-hw-led') {
      if (hw.calRunning) { stopHwCalibration(true); return; }
      if (hw.acquired) releaseHwLed(false);
      else acquireHwLed(false);
      return;
    }
    if (act === 'refresh-hw-led') {
      probeHwLed(false).then((ok) => { if (ok && cfg.hwLed) acquireHwLed(true); });
      return;
    }
    if (act === 'hw-cal') {
      if (hw.calRunning) stopHwCalibration(true);
      else startHwCalibration();
      return;
    }
    if (act === 'hw-map-real' || act === 'hw-map-single') {
      cfg.hwChannelMap = deepClone(act === 'hw-map-real' ? HW_MAP_REAL : HW_MAP_SINGLE);
      cfg.hwMapVersion = 4;
      cfg.hwBackend = 'i2c';
      saveConfig();
      syncControls();
      if (cfg.hwLed) acquireHwLed(false);
      toast(act === 'hw-map-real' ? '已恢复真机实测映射（6 白 / 5 红 / 5 蓝）' : '已切换为白色单通道逐颗映射', 'green');
      return;
    }
    if (act === 'refresh-temp') {
      pollThermal(true).then(() => {
        updateThermalUI();
        if (modalOpen) syncControls();
        toast(thermal.temp !== null ? thermalLabel() : (thermal.error || '未获取到温度'), thermal.temp !== null ? 'green' : 'red');
      });
      return;
    }
  }

  // 逐颗控制：修改任意一颗时自动切换到「逐颗自定义」灯效
  function ensureManualMode() {
    if (cfg.content !== 'effect' || cfg.effect !== 'manual') {
      cfg.content = 'effect';
      cfg.effect = 'manual';
      cfg.lastEffect = 'manual';
    }
    cfg.ledOn = true;
  }

  function setLedItem(idx, patch) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= LED_COUNT) return;
    const list = normalizeLeds(cfg.leds);
    const cur = list[idx];
    if (patch && patch.on !== undefined) cur.on = !!patch.on;
    if (patch && patch.color !== undefined) cur.color = safeHex(patch.color, cur.color);
    if (patch && patch.bright !== undefined) cur.bright = clamp(Number(patch.bright) || 0, 0, 100);
    cfg.leds = list;
    ensureManualMode();
    afterChange();
  }

  function resetConfig() {
    const fresh = deepClone(DEFAULTS);
    Object.keys(DEFAULTS).forEach((k) => {
      if (k === 'widget') return;
      cfg[k] = fresh[k];
    });
    cfg.widget = fresh.widget;
    cfg.leds = normalizeLeds(cfg.leds);
    evalThermal();
    persistNow();
    applyWidgetStyle();
    syncControls();
    refreshBadges();
    updateThermalUI();
    if (cfg.hwLed) acquireHwLed(false);
    else releaseHwLed(false);
    toast('已恢复默认配置', 'green');
  }

  function applyBind(bind, el) {
    if (bind === 'ledOn') { setLedOn(!!el.checked); return; }
    switch (bind) {
      case 'color': cfg.color = safeHex(el.value, cfg.color); break;
      case 'color2': cfg.color2 = safeHex(el.value, cfg.color2); break;
      case 'progressColor': cfg.progressColor = safeHex(el.value, cfg.progressColor); break;
      case 'progressColor2': cfg.progressColor2 = safeHex(el.value, cfg.progressColor2); break;
      case 'trackColor': cfg.trackColor = safeHex(el.value, cfg.trackColor); break;
      case 'brightnessPct': cfg.brightness = clamp(Number(el.value) / 100, 0.15, 1); break;
      case 'speedPct': cfg.speed = clamp(Number(el.value) / 100, 0.25, 3); break;
      case 'opacityPct': cfg.widget.opacity = clamp(Number(el.value) / 100, 0.4, 1); break;
      case 'speedMax': cfg.speedMax = clamp(Number(el.value) || 100, 1, 5000); break;
      case 'showLabel': cfg.widget.showLabel = !!el.checked; break;
      case 'enabled': cfg.enabled = !!el.checked; break;
      case 'hwDimMax': cfg.hwDimMax = clamp(Number(el.value) || DEFAULTS.hwDimMax, 32, 255); break;
      case 'maskL5': cfg.maskL5 = !!el.checked; break;
      case 'tempControl':
        cfg.tempControl = !!el.checked;
        evalThermal();
        break;
      case 'tempLow':
        cfg.tempLow = clamp(Number(el.value) || DEFAULTS.tempLow, 20, 90);
        if (cfg.tempLow >= cfg.tempHigh) cfg.tempHigh = Math.min(110, cfg.tempLow + 1);
        evalThermal();
        break;
      case 'tempHigh':
        cfg.tempHigh = clamp(Number(el.value) || DEFAULTS.tempHigh, 21, 110);
        if (cfg.tempHigh <= cfg.tempLow) cfg.tempLow = Math.max(20, cfg.tempHigh - 1);
        evalThermal();
        break;
      case 'tempColorLow': cfg.tempColorLow = safeHex(el.value, cfg.tempColorLow); break;
      case 'tempColorMid': cfg.tempColorMid = safeHex(el.value, cfg.tempColorMid); break;
      case 'tempColorHigh': cfg.tempColorHigh = safeHex(el.value, cfg.tempColorHigh); break;
      case 'tempBlink': cfg.tempBlink = !!el.checked; break;
      case 'tempBlinkSec': cfg.tempBlinkSec = clamp(Number(el.value) || DEFAULTS.tempBlinkSec, 0.15, 3); break;
      case 'tempMaxRange':
        cfg.tempMaxRange = clamp(Number(el.value) || DEFAULTS.tempMaxRange, 40, 120);
        break;
      case 'hwLed':
        cfg.hwLed = !!el.checked;
        if (cfg.hwLed) acquireHwLed(false);
        else releaseHwLed(false);
        return;
      default: return;
    }
    saveConfig();
    refreshBadges();
    updateThermalUI();
    applyWidgetStyle();
    syncExtControls();
    updateExtPanel();
    syncDaemonFrames(false);
  }

  function setText(sel, text) {
    if (!modal) return;
    const el = modal.querySelector(sel);
    if (el) el.textContent = text;
  }

  function refreshBadges() {
    if (!modal) return;
    const qa = (sel) => Array.prototype.slice.call(modal.querySelectorAll(sel));

    setText('#v50led-color-hex', cfg.color);
    setText('#v50led-color2-hex', cfg.color2);
    setText('#v50led-progress-hex', cfg.progressColor);
    setText('#v50led-progress2-hex', cfg.progressColor2);
    setText('#v50led-track-hex', cfg.trackColor);
    setText('#v50led-power-text', cfg.ledOn ? 'LED 开' : 'LED 关');
    const powerCtl = modal.querySelector('#v50led-power-ctl');
    if (powerCtl) powerCtl.classList.toggle('is-off', !cfg.ledOn);

    qa('[data-effect]').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-effect') === cfg.effect));
    qa('[data-content]').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-content') === cfg.content));
    qa('[data-size]').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-size') === cfg.widget.size));
    qa('[data-speed-source]').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-speed-source') === cfg.speedSource));
    qa('[data-signal-source]').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-signal-source') === cfg.signalSource));
    qa('[data-speedmax]').forEach((b) => b.classList.toggle('is-active', Number(b.getAttribute('data-speedmax')) === Number(cfg.speedMax)));

    qa('[data-show]').forEach((el) => {
      const list = String(el.getAttribute('data-show') || '').split(/\s+/);
      el.style.display = list.indexOf(cfg.content) !== -1 ? '' : 'none';
    });

    const valMap = {
      brightnessPct: Math.round(cfg.brightness * 100) + '%',
      speedPct: Number(cfg.speed).toFixed(2) + '×',
      opacityPct: Math.round(cfg.widget.opacity * 100) + '%',
      hwDimMax: String(cfg.hwDimMax),
      tempLow: cfg.tempLow + '℃',
      tempHigh: cfg.tempHigh + '℃',
      tempBlinkSec: Number(cfg.tempBlinkSec).toFixed(1) + 's'
    };
    qa('[data-val]').forEach((el) => {
      const k = el.getAttribute('data-val');
      if (valMap[k] !== undefined) el.textContent = valMap[k];
    });
    qa('[data-hw-backend]').forEach((b) => {
      b.classList.toggle('is-active', b.getAttribute('data-hw-backend') === cfg.hwBackend);
    });
    syncHwMapUI();
    syncLedPopup();
    updateThermalUI();
  }

  function syncHwMapUI() {
    if (!modal) return;
    const grid = modal.querySelector('#v50led-hw-map-grid');
    if (!grid) return;
    const map = normalizeHwChannelMap(cfg.hwChannelMap);
    const existing = grid.querySelectorAll('[data-hw-map-input]');
    if (existing.length === LED_COUNT && map.every((g, i) => existing[i].value === g.join(','))) return;
    grid.innerHTML = map.map((g, i) =>
      '<label class="v50led-hw-map-item"><span>LED ' + (i + 1) + '</span>' +
      '<input type="text" data-hw-map-input="' + i + '" value="' + g.join(',') + '" spellcheck="false" aria-label="LED ' + (i + 1) + ' 通道映射"></label>'
    ).join('');
  }

  // ============================================================
  // 10.5 逐颗调色弹窗（点击预览灯带 / 悬浮灯带上的 LED → HSV 色盘 + 亮度条）
  // ============================================================
  const ledPopup = { el: null, idx: -1, wheel: null, ctx: null, cache: null, cacheSize: 0, dragging: false, h: 0, s: 0, anchorCanvas: null };

  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d) {
      if (mx === r) h = ((g - b) / d) % 6;
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
      if (h < 0) h += 1;
    }
    return { h, s: mx === 0 ? 0 : d / mx, v: mx };
  }
  function rgbHex(rgb) {
    return '#' + rgb.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
  }

  function ledIndexAt(canvas, clientX, clientY) {
    if (!canvas) return -1;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left, y = clientY - rect.top;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (x < 0 || y < 0 || x > w || y > h) return -1;
    const n = LED_COUNT;
    const padX = Math.max(10, w * 0.036);
    const cell = (w - padX * 2) / n;
    const cy = h / 2;
    const ledR = Math.min(cell * 0.28, h * 0.23);
    const hitR = Math.max(ledR * 1.6, cell * 0.44);
    for (let i = 0; i < n; i++) {
      const cx = padX + cell * (i + 0.5);
      if (Math.hypot(x - cx, y - cy) <= hitR) return i;
    }
    return -1;
  }

  function buildWheelCache(size) {
    if (ledPopup.cache && ledPopup.cacheSize === size) return ledPopup.cache;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const R = size / 2 - 2, cx = size / 2, cy = size / 2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - cx + 0.5, dy = y - cy + 0.5;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > R) continue;
        let ang = Math.atan2(dy, dx);
        if (ang < 0) ang += Math.PI * 2;
        const rgb = hsvToRgb(ang / (Math.PI * 2), clamp(dist / R, 0, 1), 1);
        const p = (y * size + x) * 4;
        img.data[p] = Math.round(clamp(rgb[0], 0, 255));
        img.data[p + 1] = Math.round(clamp(rgb[1], 0, 255));
        img.data[p + 2] = Math.round(clamp(rgb[2], 0, 255));
        img.data[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    ledPopup.cache = c;
    ledPopup.cacheSize = size;
    return c;
  }

  function drawLedWheel() {
    const wheel = ledPopup.wheel;
    if (!wheel) return;
    const size = 176;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const px = Math.round(size * dpr);
    if (wheel.width !== px || wheel.height !== px) { wheel.width = px; wheel.height = px; }
    const ctx = wheel.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(buildWheelCache(size), 0, 0, size, size);
    const R = size / 2 - 2, cx = size / 2, cy = size / 2;
    const ang = ledPopup.h * Math.PI * 2;
    const x = cx + Math.cos(ang) * R * ledPopup.s;
    const y = cy + Math.sin(ang) * R * ledPopup.s;
    ctx.beginPath();
    ctx.arc(x, y, 6.5, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 8.5, 0, Math.PI * 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(0,0,0,.65)';
    ctx.stroke();
  }

  function ensureLedPopup() {
    if (ledPopup.el && ledPopup.el.isConnected) return ledPopup.el;
    const el = document.createElement('div');
    el.id = 'v50led-led-popup';
    el.className = 'v50led-led-popup';
    el.style.display = 'none';
    el.innerHTML =
      '<div class="v50led-lp-head">' +
        '<span class="v50led-lp-title"><span data-lp-title>LED 1</span><span class="v50led-lp-ch" data-lp-ch></span></span>' +
        '<label class="v50led-switch v50led-switch-sm" title="点亮 / 熄灭该灯"><input type="checkbox" data-lp-on aria-label="该灯开关"><span></span></label>' +
        '<button type="button" class="v50led-lp-close" data-lp-close aria-label="关闭">✕</button>' +
      '</div>' +
      '<canvas class="v50led-lp-wheel" data-lp-wheel width="352" height="352" aria-label="色盘"></canvas>' +
      '<div class="v50led-lp-row">' +
        '<div class="v50led-lp-rgb">' +
          '<label class="v50led-lp-rgb-item"><input type="number" class="v50led-lp-rgb-input" data-lp-r min="0" max="255" step="1" value="255" aria-label="R 红色值"><span>R</span></label>' +
          '<label class="v50led-lp-rgb-item"><input type="number" class="v50led-lp-rgb-input" data-lp-g min="0" max="255" step="1" value="255" aria-label="G 绿色值"><span>G</span></label>' +
          '<label class="v50led-lp-rgb-item"><input type="number" class="v50led-lp-rgb-input" data-lp-b min="0" max="255" step="1" value="255" aria-label="B 蓝色值"><span>B</span></label>' +
        '</div>' +
        '<div class="v50led-lp-note-row"><span class="v50led-lp-note" data-lp-note></span></div>' +
      '</div>' +
      '<div class="v50led-lp-bright">' +
        '<span class="v50led-lp-label">亮度</span>' +
        '<input type="range" min="0" max="100" step="1" data-lp-bright aria-label="LED 亮度">' +
        '<input type="number" class="v50led-lp-val" data-lp-val min="0" max="100" step="1" value="100" aria-label="LED 亮度数值">' +
      '</div>';
    getPortal().appendChild(el);
    ledPopup.el = el;
    ledPopup.wheel = el.querySelector('[data-lp-wheel]');

    el.querySelector('[data-lp-close]').addEventListener('click', closeLedPopup);
    el.querySelector('[data-lp-on]').addEventListener('change', (e) => {
      if (ledPopup.idx < 0) return;
      const cur = normalizeLeds(cfg.leds)[ledPopup.idx];
      const on = !!e.target.checked;
      setLedItem(ledPopup.idx, { on, bright: on && cur.bright <= 0 ? 100 : cur.bright });
    });
    const brEl = el.querySelector('[data-lp-bright]');
    const numEl = el.querySelector('[data-lp-val]');
    const applyBright = (raw) => {
      if (ledPopup.idx < 0) return;
      const v = clamp(Math.round(Number(raw) || 0), 0, 100);
      setLedItem(ledPopup.idx, { bright: v, on: v > 0 ? true : false });
    };
    brEl.addEventListener('input', () => applyBright(brEl.value));
    numEl.addEventListener('input', () => { if (numEl.value !== '') applyBright(numEl.value); });
    numEl.addEventListener('change', () => {
      const v = clamp(Math.round(Number(numEl.value) || 0), 0, 100);
      numEl.value = String(v);
      applyBright(v);
    });
    const rEl = el.querySelector('[data-lp-r]');
    const gEl = el.querySelector('[data-lp-g]');
    const bEl = el.querySelector('[data-lp-b]');
    const rgbInputs = [rEl, gEl, bEl];
    const applyRgb = () => {
      if (ledPopup.idx < 0) return;
      if (rEl.value === '' || gEl.value === '' || bEl.value === '') return;
      const r = clamp(Math.round(Number(rEl.value) || 0), 0, 255);
      const g = clamp(Math.round(Number(gEl.value) || 0), 0, 255);
      const b = clamp(Math.round(Number(bEl.value) || 0), 0, 255);
      setLedItem(ledPopup.idx, { color: rgbHex([r, g, b]), on: true });
    };
    rgbInputs.forEach((inp) => {
      inp.addEventListener('input', () => { if (rEl.value !== '' && gEl.value !== '' && bEl.value !== '') applyRgb(); });
      inp.addEventListener('change', () => {
        const v = clamp(Math.round(Number(inp.value) || 0), 0, 255);
        inp.value = String(v);
        applyRgb();
      });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') inp.blur(); });
    });

    const wheel = ledPopup.wheel;
    const pick = (e) => {
      if (ledPopup.idx < 0) return;
      const rect = wheel.getBoundingClientRect();
      const size = Math.min(rect.width, rect.height) || 176;
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx, dy = e.clientY - cy;
      const R = size / 2 - 2;
      let ang = Math.atan2(dy, dx);
      if (ang < 0) ang += Math.PI * 2;
      const h = ang / (Math.PI * 2);
      const s = clamp(Math.sqrt(dx * dx + dy * dy) / R, 0, 1);
      ledPopup.h = h;
      ledPopup.s = s;
      const hex = rgbHex(hsvToRgb(h, s, 1));
      setLedItem(ledPopup.idx, { color: hex, on: true });
    };
    wheel.addEventListener('pointerdown', (e) => {
      ledPopup.dragging = true;
      try { wheel.setPointerCapture(e.pointerId); } catch (err) {}
      pick(e);
      e.preventDefault();
    });
    wheel.addEventListener('pointermove', (e) => { if (ledPopup.dragging) pick(e); });
    const endDrag = () => { ledPopup.dragging = false; };
    wheel.addEventListener('pointerup', endDrag);
    wheel.addEventListener('pointercancel', endDrag);
    return el;
  }

  function syncLedPopup() {
    if (!ledPopup.el || ledPopup.idx < 0) return;
    const item = normalizeLeds(cfg.leds)[ledPopup.idx];
    const map = normalizeHwChannelMap(cfg.hwChannelMap);
    const el = ledPopup.el;
    const ch = (map[ledPopup.idx] || []).join(',');
    const title = el.querySelector('[data-lp-title]');
    if (title) title.textContent = 'LED ' + (ledPopup.idx + 1);
    const chEl = el.querySelector('[data-lp-ch]');
    if (chEl) chEl.textContent = 'CH ' + ch;
    const onEl = el.querySelector('[data-lp-on]');
    if (onEl) onEl.checked = !!item.on;
    const brEl = el.querySelector('[data-lp-bright]');
    if (brEl && String(brEl.value) !== String(Math.round(item.bright))) brEl.value = Math.round(item.bright);
    const valEl = el.querySelector('[data-lp-val]');
    if (valEl && document.activeElement !== valEl && valEl.value !== String(Math.round(item.bright))) valEl.value = String(Math.round(item.bright));
    const rgb = hexToRgb(item.color);
    const rEl = el.querySelector('[data-lp-r]');
    const gEl = el.querySelector('[data-lp-g]');
    const bEl = el.querySelector('[data-lp-b]');
    if (rEl && document.activeElement !== rEl && rEl.value !== String(rgb[0])) rEl.value = String(rgb[0]);
    if (gEl && document.activeElement !== gEl && gEl.value !== String(rgb[1])) gEl.value = String(rgb[1]);
    if (bEl && document.activeElement !== bEl && bEl.value !== String(rgb[2])) bEl.value = String(rgb[2]);
    const note = el.querySelector('[data-lp-note]');
    if (note) note.textContent = ledPopup.idx === 4 ? 'L5 仅白色' : '';
    if (!ledPopup.dragging) {
      const hsv = rgbToHsv.apply(null, hexToRgb(item.color));
      ledPopup.h = hsv.h;
      ledPopup.s = hsv.s;
    }
    drawLedWheel();
  }

  function positionLedPopup() {
    const el = ledPopup.el;
    const canvas = ledPopup.anchorCanvas || previewCanvas;
    if (!el || !canvas || ledPopup.idx < 0) return;
    const rect = canvas.getBoundingClientRect();
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w < 2 || h < 2) return;
    const padX = Math.max(10, w * 0.036);
    const cell = (w - padX * 2) / LED_COUNT;
    const cx = padX + cell * (ledPopup.idx + 0.5);
    const cy = h / 2;
    const ledR = Math.min(cell * 0.28, h * 0.23);
    const pw = el.offsetWidth || 224, ph = el.offsetHeight || 300;
    let x = rect.left + cx - pw / 2;
    let y = rect.top + cy + ledR + 12;
    if (y + ph > window.innerHeight - 8) y = rect.top + cy - ledR - 12 - ph;
    if (y < 8) y = 8;
    x = clamp(x, 8, Math.max(8, window.innerWidth - pw - 8));
    el.style.left = Math.round(x) + 'px';
    el.style.top = Math.round(y) + 'px';
  }

  function openLedPopup(idx, canvas) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= LED_COUNT) return;
    const el = ensureLedPopup();
    ledPopup.idx = idx;
    ledPopup.anchorCanvas = canvas || previewCanvas;
    const item = normalizeLeds(cfg.leds)[idx];
    const hsv = rgbToHsv.apply(null, hexToRgb(item.color));
    ledPopup.h = hsv.h;
    ledPopup.s = hsv.s;
    el.classList.toggle('is-light', document.documentElement.classList.contains('kn-theme-light'));
    el.style.display = 'block';
    syncLedPopup();
    positionLedPopup();
  }

  function closeLedPopup() {
    if (ledPopup.el) ledPopup.el.style.display = 'none';
    ledPopup.idx = -1;
    ledPopup.dragging = false;
  }

  function syncControls() {
    if (!modal) return;
    const getters = {
      color: () => cfg.color,
      color2: () => cfg.color2,
      progressColor: () => cfg.progressColor,
      progressColor2: () => cfg.progressColor2,
      trackColor: () => cfg.trackColor,
      brightnessPct: () => Math.round(cfg.brightness * 100),
      speedPct: () => Math.round(cfg.speed * 100),
      opacityPct: () => Math.round(cfg.widget.opacity * 100),
      speedMax: () => cfg.speedMax,
      showLabel: () => !!cfg.widget.showLabel,
      enabled: () => !!cfg.enabled,
      ledOn: () => !!cfg.ledOn,
      hwLed: () => !!cfg.hwLed,
      hwDimMax: () => cfg.hwDimMax,
      maskL5: () => !!cfg.maskL5,
      tempControl: () => !!cfg.tempControl,
      tempLow: () => cfg.tempLow,
      tempHigh: () => cfg.tempHigh,
      tempColorLow: () => cfg.tempColorLow,
      tempColorMid: () => cfg.tempColorMid,
      tempColorHigh: () => cfg.tempColorHigh,
      tempBlink: () => !!cfg.tempBlink,
      tempBlinkSec: () => cfg.tempBlinkSec,
      tempMaxRange: () => cfg.tempMaxRange
    };
    Array.prototype.slice.call(modal.querySelectorAll('[data-bind]')).forEach((el) => {
      const k = el.getAttribute('data-bind');
      const g = getters[k];
      if (!g) return;
      const v = g();
      if (el.type === 'checkbox') el.checked = !!v;
      else el.value = v;
    });
    refreshBadges();
    syncExtControls();
    updateExtPanel();
  }

  function placePreset(pos) {
    if (!widget) return;
    const w = widget.offsetWidth || 360, h = widget.offsetHeight || 110;
    const vw = window.innerWidth, vh = window.innerHeight;
    const m = 18;
    const x = pos === 'tl' || pos === 'bl' ? m : vw - w - m;
    const y = pos === 'tl' || pos === 'tr' ? m : vh - h - m;
    cfg.widget.x = Math.round(x);
    cfg.widget.y = Math.round(y);
    persistNow();
    applyWidgetStyle();
    toast('灯条位置已更新', 'green');
  }

  function openModal() {
    if (!modal) buildModal();
    modalOpen = true;
    modal.classList.add('is-open');
    try { modal.style.setProperty('display', 'flex', 'important'); } catch (e) {}
    syncTheme();
    switchTab(modal.querySelector('.v50led-tab-btn.is-active') ? modal.querySelector('.v50led-tab-btn.is-active').getAttribute('data-tab') : 'effect');
    syncControls();
    refreshIndicator();
    poll();
  }

  function closeModal() {
    if (!modal) return;
    closeLedPopup();
    modalOpen = false;
    modal.classList.remove('is-open');
    try { modal.style.removeProperty('display'); } catch (e) {}
    persistNow();
  }

  // ============================================================
  // 11. 设备物理指示灯
  // ============================================================
  async function refreshIndicator() {
    const desc = document.getElementById('v50led-indicator-desc');
    const btn = document.getElementById('v50led-indicator-btn');
    if (!desc || !btn) return;

    if (typeof getData !== 'function') {
      indicatorState.supported = false;
      desc.textContent = '当前页面环境不支持读取设备指示灯状态';
      btn.disabled = true;
      return;
    }
    try {
      const res = await getData(new URLSearchParams({ cmd: 'indicator_light_switch' }));
      if (res && res.indicator_light_switch !== undefined && res.indicator_light_switch !== null && res.indicator_light_switch !== '') {
        indicatorState.supported = true;
        indicatorState.on = String(res.indicator_light_switch) === '1';
        desc.textContent = indicatorState.on ? '当前状态：开启（硬件指示灯亮起）' : '当前状态：关闭（硬件指示灯熄灭）';
        btn.disabled = false;
        btn.textContent = indicatorState.on ? '关闭指示灯' : '开启指示灯';
      } else {
        indicatorState.supported = false;
        desc.textContent = '设备未返回指示灯状态（可能需要登录 UFI-TOOLS）';
        btn.disabled = true;
      }
    } catch (e) {
      indicatorState.supported = false;
      desc.textContent = '读取失败：请确认已登录 UFI-TOOLS 后重试';
      btn.disabled = true;
    }
  }

  async function toggleIndicator() {
    if (indicatorState.busy) return;
    if (typeof login !== 'function' || typeof postData !== 'function') {
      toast('当前页面环境不支持该操作', 'red');
      return;
    }
    indicatorState.busy = true;
    const btn = document.getElementById('v50led-indicator-btn');
    if (btn) btn.disabled = true;
    try {
      const cookie = await login();
      if (!cookie) {
        toast('登录设备后台失败，请确认已登录 UFI-TOOLS', 'red');
        return;
      }
      const next = !indicatorState.on;
      const res = await postData(cookie, {
        goformId: 'INDICATOR_LIGHT_SETTING',
        indicator_light_switch: next ? '1' : '0'
      });
      let json = null;
      try { json = await res.json(); } catch (e) {}
      if (json && json.result === 'success') {
        toast(next ? '设备指示灯已开启' : '设备指示灯已关闭', 'green');
      } else {
        toast('切换失败：' + (json && json.result ? json.result : '未知错误'), 'red');
      }
    } catch (e) {
      toast('切换失败：' + (e && e.message ? e.message : '网络错误'), 'red');
    } finally {
      indicatorState.busy = false;
      await refreshIndicator();
    }
  }

  // ============================================================
  // 11.5 真机 LED 逐颗独立驱动（/api/root_shell → AW9523B I2C）
  //   - AW9523B (bus 3, 0x5b) 的 0x20–0x2F 为 16 路独立 DIM 电流寄存器
  //   - 将 6 颗 LED 映射到独立通道组，跑马灯 / 流水灯 / 进度条逐颗独立亮灭
  //   - 支持逐通道扫光校准与自定义映射
  //   - 接管前保存 AW9523B 寄存器与 sysfs 状态，释放时恢复
  //   - 保留 v2.0.0 的 /sys/class/leds 整组驱动作为兼容回退
  // ============================================================
  const HW_CHANNEL_ORDER = ['red', 'green', 'blue', 'sc27xx:red', 'sc27xx:green', 'sc27xx:blue', 'aw_led'];

  function channelColorKey(name) {
    const low = String(name || '').toLowerCase();
    if (/(^|:)red$/.test(low)) return 'r';
    if (/(^|:)green$/.test(low)) return 'g';
    if (/(^|:)blue$/.test(low)) return 'b';
    return 'sum';
  }

  function normTrigger(s) {
    const t = String(s || '').trim().split(/\s+/)[0] || 'none';
    return t.replace(/^\[|\]$/g, '') || 'none';
  }

  function extractShellResult(res) {
    if (res && typeof res === 'object') {
      if (res.content !== undefined) return String(res.content);
      if (res.done !== undefined) return '';
    }
    return String(res == null ? '' : res);
  }

  async function callRootShell(cmd, timeout) {
    syncAuth();
    if (typeof runShellWithRoot === 'function') {
      try {
        const out = await runShellWithRoot(cmd, timeout || 10000);
        if (out && out.success) return { ok: true, content: extractShellResult(out.content) };
        return { ok: false, error: (out && out.content) || 'root shell 执行失败' };
      } catch (e) {}
    }
    try {
      const base = (typeof KANO_baseURL !== 'undefined' && KANO_baseURL) ? KANO_baseURL : '/api';
      const headers = (typeof common_headers !== 'undefined' && common_headers) ? Object.assign({}, common_headers) : {};
      headers['Content-Type'] = 'application/json';
      const res = await fetch(base + '/root_shell', {
        method: 'POST',
        headers,
        body: JSON.stringify({ command: cmd, timeout: timeout || 10000 })
      });
      const json = await res.json();
      if (json && json.error) return { ok: false, error: json.error };
      return { ok: true, content: extractShellResult(json && json.result) };
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : '网络错误' };
    }
  }

  function parseHwProbe(text) {
    const out = [];
    String(text || '').split('\n').forEach((line) => {
      const p = line.trim().split('|');
      if (p.length < 4) return;
      const name = p[0], max = Number(p[1]), brightness = Number(p[2]);
      if (!/^[a-zA-Z0-9:_.-]+$/.test(name) || !Number.isFinite(max) || max <= 0) return;
      out.push({
        name,
        path: '/sys/class/leds/' + name,
        max,
        brightness: Number.isFinite(brightness) ? brightness : 0,
        trigger: normTrigger(p[3]),
        color: channelColorKey(name)
      });
    });
    return out;
  }

  function normalizeHwChannelMap(map) {
    if (!Array.isArray(map) || map.length !== LED_COUNT) return deepClone(HW_MAP_REAL);
    const used = new Set();
    const out = [];
    for (let i = 0; i < LED_COUNT; i++) {
      const raw = Array.isArray(map[i]) ? map[i] : String(map[i] || '').split(/[,\s]+/);
      const list = [];
      raw.forEach((v) => {
        const n = Number(v);
        if (Number.isInteger(n) && n >= 0 && n < AW_DIM_COUNT && !list.includes(n)) list.push(n);
      });
      if (!list.length) return deepClone(HW_MAP_REAL);
      out.push(list);
      list.forEach((n) => used.add(n));
    }
    return used.size < LED_COUNT ? deepClone(HW_MAP_REAL) : out;
  }

  function awDimReg(ch) {
    return '0x' + (AW_DIM_FIRST + ch).toString(16);
  }

  function probeCommand() {
    const aw = 'echo "AW_CHIPID=$(i2cget -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + AW_REG_CHIPID + ' 2>/dev/null)"; ' +
      'echo "AW_MODE0=$(i2cget -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + AW_REG_MODE0 + ' 2>/dev/null)"; ' +
      'echo "AW_MODE1=$(i2cget -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + AW_REG_MODE1 + ' 2>/dev/null)"; ' +
      'echo -n "AW_DIMS="; for r in $(seq 32 47); do i2cget -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' $r 2>/dev/null; done; echo';
    const sysfs = 'for p in /sys/class/leds/*; do n=${p##*/}; case "$n" in mmc*) continue;; esac; echo "$n|$(cat $p/max_brightness 2>/dev/null)|$(cat $p/brightness 2>/dev/null)|$(cat $p/trigger 2>/dev/null | sed "s/ .*//")"; done';
    return aw + '; ' + sysfs;
  }

  function parseAwProbe(text) {
    const s = String(text || '');
    const chip = /AW_CHIPID=(0x[0-9a-fA-F]{2})/.exec(s);
    const m0 = /AW_MODE0=(0x[0-9a-fA-F]{2})/.exec(s);
    const m1 = /AW_MODE1=(0x[0-9a-fA-F]{2})/.exec(s);
    const dims = /AW_DIMS=([^\n]*)/.exec(s);
    const vals = dims ? (dims[1].match(/0x[0-9a-fA-F]{2}/g) || []) : [];
    const out = {
      chipid: chip ? parseInt(chip[1], 16) : null,
      mode0: m0 ? parseInt(m0[1], 16) : 0,
      mode1: m1 ? parseInt(m1[1], 16) : 0,
      dims: []
    };
    for (let i = 0; i < AW_DIM_COUNT; i++) {
      out.dims.push(vals[i] ? parseInt(vals[i], 16) : 0);
    }
    return out;
  }

  async function probeHwLed(silent) {
    if (hw.busy && !await waitHwIdle(2000)) return false;
    hw.busy = true;
    try {
      const res = await callRootShell(probeCommand(), 12000);
      if (!res.ok) {
        hw.backend = null;
        hw.i2cAvailable = false;
        hw.probed = true;
        hw.error = '无法访问 root shell：' + res.error + '（请在 UFI-TOOLS 高级功能中开启 root shell）';
        updateHwLedUI();
        if (!silent) toast(hw.error, 'red');
        return false;
      }
      hw.backend = 'root';
      const aw = parseAwProbe(res.content);
      hw.i2cAvailable = aw.chipid === 0x23;
      hw.i2cRegs = aw;
      const list = parseHwProbe(res.content);
      list.sort((a, b) => {
        const ia = HW_CHANNEL_ORDER.indexOf(a.name), ib = HW_CHANNEL_ORDER.indexOf(b.name);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
      hw.channels = list.filter((ch) => ch.name !== 'aw_led').slice(0, LED_COUNT);
      hw.enableChannel = list.find((ch) => ch.name === 'aw_led') || null;
      hw.probed = true;
      hw.error = (hw.i2cAvailable || hw.channels.length) ? '' : '未发现可写的 LED 通道';
      updateHwLedUI();
      if (!silent) {
        toast(hw.i2cAvailable
          ? '探测到 AW9523B 16 路独立通道，可逐颗控制 6 颗 LED'
          : ('探测到 ' + hw.channels.length + ' 个 sysfs 通道（分组控制）'),
        (hw.i2cAvailable || hw.channels.length) ? 'green' : 'red');
      }
      return hw.i2cAvailable || hw.channels.length > 0;
    } catch (e) {
      hw.error = '探测失败：' + (e && e.message ? e.message : '未知错误');
      hw.probed = true;
      updateHwLedUI();
      if (!silent) toast(hw.error, 'red');
      return false;
    } finally {
      hw.busy = false;
    }
  }

  // 把期望 RGB 分解到实物「白 + 红 + 蓝」三种芯片（板子没有绿色芯片，绿色由白光近似）
  // 白光承担三色公共分量与绿色分量；红/蓝通道只补白光之外的饱和色度
  function awColorFactors(c) {
    const r = clamp((Number(c[0]) || 0) / 255, 0, 1);
    const g = clamp((Number(c[1]) || 0) / 255, 0, 1);
    const b = clamp((Number(c[2]) || 0) / 255, 0, 1);
    const base = Math.min(r, g, b);
    const w = clamp(base + 0.55 * Math.max(0, g - base), 0, 1);
    const rest = Math.max(0.01, 1 - w);
    return {
      w,
      r: clamp((r - w) / rest, 0, 1),
      b: clamp((b - w) / rest, 0, 1)
    };
  }

  // 按真机实测映射把 6 颗 LED 的颜色/亮度换算成 AW9523B 16 路 DIM 值
  function computeAwDims(leds) {
    const dims = new Array(AW_DIM_COUNT).fill(0);
    const map = normalizeHwChannelMap(cfg.hwChannelMap);
    const gain = cfg.hwDimMax;
    for (let i = 0; i < LED_COUNT; i++) {
      const led = leds[i % leds.length] || { c: [0, 0, 0], a: 0 };
      // 第 5 颗（索引 4）仅白色通道：非白色时强制屏蔽，避免串色
      const masked = i === 4 && cfg.maskL5 && led.a > 0 && l5NeedsMask(led.c || [0, 0, 0]);
      const a = masked ? 0 : clamp(Number(led.a) || 0, 0, 1) * clamp(Number(cfg.brightness) || 0, 0, 1);
      const factors = awColorFactors(led.c || [0, 0, 0]);
      (map[i] || []).forEach((ch) => {
        if (ch < 0 || ch >= AW_DIM_COUNT) return;
        const role = AW_CH_COLOR[ch];
        const factor = role === 'r' ? factors.r : (role === 'b' ? factors.b : factors.w);
        const v = Math.round(clamp(a * factor, 0, 1) * gain);
        if (v > dims[ch]) dims[ch] = v;
      });
    }
    // 未被映射的通道强制熄灭，避免残留亮度
    return dims;
  }

  // 只下发与上帧不同的通道，降低 root shell 开销（16 路全写约 150ms）
  function buildAwCommand(dims) {
    const cmds = [];
    for (let ch = 0; ch < AW_DIM_COUNT; ch++) {
      const v = clamp(Math.round(dims[ch] || 0), 0, 255);
      if (v === hw.lastDims[ch] && !hw.calRunning) continue;
      cmds.push('i2cset -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + awDimReg(ch) + ' 0x' + v.toString(16).padStart(2, '0') + ' b');
    }
    return cmds.join('; ');
  }

  function buildHwCommand(leds) {
    if (hw.mode === 'i2c') return buildAwCommand(computeAwDims(leds));
    const cmds = [];
    hw.channels.forEach((ch, i) => {
      const led = leds[i % leds.length] || { c: [0, 0, 0], a: 0 };
      const a = clamp(Number(led.a) || 0, 0, 1) * clamp(Number(cfg.brightness) || 0, 0, 1);
      const c = led.c || [0, 0, 0];
      let factor;
      if (ch.color === 'r') factor = c[0] / 255;
      else if (ch.color === 'g') factor = c[1] / 255;
      else if (ch.color === 'b') factor = c[2] / 255;
      else factor = (c[0] + c[1] + c[2]) / 765;
      const v = Math.round(clamp(a * factor, 0, 1) * ch.max);
      cmds.push('echo ' + v + ' > ' + ch.path + '/brightness');
    });
    return cmds.join('; ');
  }

  function buildHwRestoreCommand() {
    const cmds = [];
    if (hw.mode === 'i2c' && hw.savedI2c) {
      const s = hw.savedI2c;
      cmds.push('i2cset -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + AW_REG_MODE0 + ' 0x' + s.mode0.toString(16).padStart(2, '0') + ' b');
      cmds.push('i2cset -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + AW_REG_MODE1 + ' 0x' + s.mode1.toString(16).padStart(2, '0') + ' b');
      s.dims.forEach((v, ch) => {
        cmds.push('i2cset -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + awDimReg(ch) + ' 0x' + v.toString(16).padStart(2, '0') + ' b');
      });
    }
    if (hw.saved) {
      Object.keys(hw.saved).forEach((name) => {
        const s = hw.saved[name];
        const p = '/sys/class/leds/' + name;
        if (s.trigger && s.trigger !== 'none') cmds.push('echo ' + s.trigger + ' > ' + p + '/trigger');
        cmds.push('echo ' + Number(s.brightness || 0) + ' > ' + p + '/brightness');
      });
    }
    return cmds.join('; ');
  }

  function saveSysfsChannels() {
    const saved = {};
    const cmds = [];
    const all = hw.channels.concat(hw.enableChannel ? [hw.enableChannel] : []);
    all.forEach((ch) => {
      saved[ch.name] = { brightness: ch.brightness, trigger: ch.trigger };
      if (ch.trigger !== 'none') cmds.push('echo none > ' + ch.path + '/trigger');
      cmds.push('echo 0 > ' + ch.path + '/brightness');
    });
    return { saved, cmds };
  }

  async function waitHwIdle(maxMs) {
    const end = Date.now() + (maxMs || 2000);
    while (hw.busy && Date.now() < end) {
      await new Promise((r) => setTimeout(r, 30));
    }
    return !hw.busy;
  }

  // ============================================================
  // 11.6 设备端常驻守护（浏览器关闭后继续跑灯效）
  //   - 守护脚本常驻设备，插件页面打开时用心跳暂停守护，由插件实时下发；
  //   - 浏览器关闭 / 进程被杀后心跳停止（心跳=0 立即接管，内容超过 2s 未变化自动接管），
  //     守护自动接管并循环播放预生成帧；
  //   - 灯效帧由插件用 computeAwDims 生成并写入 /data/local/tmp/v50led_frames.sh（0xNN 十六进制），
  //     同时写版本戳 /data/local/tmp/v50led_frames.ver，守护只读该文件判断是否重载；
  //   - 温控灯效使用 MODE=temp，由守护脚本直接读设备热区实时换色；
  //   - v3.1.1：守护每帧只 fork 2 次（i2cset + sleep），以 uptime 绝对截止时间节拍 + 扣除 sleep 开销，
  //     平均帧间隔 == FRAME_MS，关闭浏览器后速度与页面内一致、无卡顿；
  //   - 开机自启写入 /sdcard/ufi_tools_boot.sh；接管前原始寄存器保存到 v50led_orig.txt
  // ============================================================
  function installDaemonCommand() {
    return "D=/data/local/tmp; echo '" + DAEMON_B64 + "' | base64 -d > $D/v50led_daemon.sh; chmod 755 $D/v50led_daemon.sh; " +
      "if [ -f $D/v50led_daemon.pid ]; then kill $(cat $D/v50led_daemon.pid) 2>/dev/null; sleep 0.1; fi; " +
      "grep -q 'v50led_daemon.sh' /sdcard/ufi_tools_boot.sh 2>/dev/null || echo 'sh /data/local/tmp/v50led_daemon.sh >/dev/null 2>&1 &' >> /sdcard/ufi_tools_boot.sh 2>/dev/null; " +
      "nohup sh $D/v50led_daemon.sh >/dev/null 2>&1 & sleep 0.2; " +
      "echo V50DAEMON_OK";
  }

  async function ensureDaemon() {
    if (hw.daemonReady) return true;
    if (!hw.acquired || hw.mode !== 'i2c') return false;
    await callRootShell(installDaemonCommand(), 12000);
    // 安装命令内含后台启动，部分 root shell 会提前返回空内容；用独立校验命令确认守护已就绪
    const chk = await callRootShell("D=/data/local/tmp; if [ -x $D/v50led_daemon.sh ] && ps -ef | grep '[v]50led_daemon.sh' >/dev/null 2>&1; then echo V50DAEMON_OK; fi", 5000);
    if (!chk.ok || !/V50DAEMON_OK/.test(chk.content || '')) {
      hw.daemonReady = false;
      return false;
    }
    hw.daemonReady = true;
    hw.daemonFramesSig = '';
    hw.lastHeartbeatAt = 0;
    await daemonHeartbeat(true);
    return true;
  }

  async function daemonHeartbeat(force) {
    if (!hw.daemonReady || !hw.acquired || !cfg.hwLed) return;
    const now = Date.now();
    if (!force && now - hw.lastHeartbeatAt < 500) return;
    hw.lastHeartbeatAt = now;
    try {
      await callRootShell('echo 1 > /data/local/tmp/v50led_enabled; date +%s > /data/local/tmp/v50led_heartbeat', 3000);
    } catch (e) {}
  }

  // 写入灯效帧脚本 + 版本戳（守护用 read 内建读版本戳判断是否需要重新加载，避免每帧 stat）
  function daemonFramesWriteCmd(script) {
    const b64 = btoa(script);
    return "D=/data/local/tmp; echo '" + b64 + "' | base64 -d > $D/v50led_frames.tmp && mv $D/v50led_frames.tmp $D/v50led_frames.sh && echo '" + Date.now() + "' > $D/v50led_frames.ver";
  }

  function handoffToDaemon() {
    if (!hw.daemonReady || !hw.acquired || !cfg.hwLed || hw.mode !== 'i2c') return;
    const cmds = [];
    try {
      const script = daemonFramesScript();
      if (script && script !== hw.daemonFramesSig) {
        cmds.push(daemonFramesWriteCmd(script));
        hw.daemonFramesSig = script;
      }
    } catch (e) {}
    cmds.push('echo 1 > /data/local/tmp/v50led_enabled');
    cmds.push('echo 0 > /data/local/tmp/v50led_heartbeat');
    sendRootShellKeepalive(cmds.join('; '));
  }

  function disableDaemon() {
    if (!hw.daemonReady) return;
    try {
      sendRootShellKeepalive('echo 0 > /data/local/tmp/v50led_enabled; rm -f /data/local/tmp/v50led_heartbeat');
    } catch (e) {}
  }

  function parseOrigText(txt) {
    const s = String(txt || '');
    const m0 = /MODE0=(\d+)/.exec(s);
    const m1 = /MODE1=(\d+)/.exec(s);
    const dm = /DIMS=([0-9,]+)/.exec(s);
    if (!m0 || !m1 || !dm) return null;
    const dims = dm[1].split(',').map(Number);
    if (dims.length !== AW_DIM_COUNT || dims.some((v) => !Number.isFinite(v))) return null;
    return { mode0: Number(m0[1]), mode1: Number(m1[1]), dims };
  }

  async function ensureOrigFile(current) {
    if (!hw.daemonReady || !current) return current;
    const text = 'MODE0=' + current.mode0 + '\nMODE1=' + current.mode1 + '\nDIMS=' + current.dims.join(',');
    const b64 = btoa(text);
    const cmd = "D=/data/local/tmp; if [ ! -s $D/v50led_orig.txt ]; then echo '" + b64 + "' | base64 -d > $D/v50led_orig.txt; fi; cat $D/v50led_orig.txt";
    const res = await callRootShell(cmd, 4000);
    const parsed = res.ok ? parseOrigText(res.content) : null;
    return parsed || current;
  }

  function dimsForSolidColor(hex) {
    const c = hexToRgb(hex);
    const leds = [];
    for (let i = 0; i < LED_COUNT; i++) {
      leds.push({ c, a: (i === 4 && cfg.maskL5 && l5NeedsMask(c)) ? 0 : 1 });
    }
    return computeAwDims(leds);
  }

  function daemonFramesScript() {
    const zero = new Array(AW_DIM_COUNT).fill(0);
    const line = (d) => d.map((v) => '0x' + clamp(Math.round(Number(v) || 0), 0, 255).toString(16).padStart(2, '0')).join(' ');
    const single = (dims, sleep) => 'MODE=loop\nCOUNT=1\nFRAME_MS=' + Math.round((sleep || 0.5) * 1000) + '\nF0="' + line(dims) + '"\n';
    if (!cfg.ledOn) return single(zero, 0.5);
    if (cfg.content === 'effect') {
      if (cfg.effect === 'off') return single(zero, 0.5);
      if (cfg.effect === 'temp') {
        if (!cfg.tempControl) return single(dimsForSolidColor(cfg.color), 0.5);
        return 'MODE=temp\n' +
          'TEMP_LOW=' + cfg.tempLow + '\n' +
          'TEMP_HIGH=' + cfg.tempHigh + '\n' +
          'TEMP_BLINK=' + (cfg.tempBlink ? 1 : 0) + '\n' +
          'TEMP_BLINK_MS=' + Math.max(100, Math.round(cfg.tempBlinkSec * 1000)) + '\n' +
          'LOW="' + line(dimsForSolidColor(cfg.tempColorLow)) + '"\n' +
          'MID="' + line(dimsForSolidColor(cfg.tempColorMid)) + '"\n' +
          'HIGH="' + line(dimsForSolidColor(cfg.tempColorHigh)) + '"\n';
      }
      if (cfg.effect === 'solid' || cfg.effect === 'manual') {
        return single(computeAwDims(computeLeds(0)), 0.5);
      }
      const sp = clamp(Number(cfg.speed) || 1, 0.05, 6);
      const n = LED_COUNT;
      let T = 1, count = 16;
      if (cfg.effect === 'breath') { T = (Math.PI * 2) / (2.4 * sp); count = 20; }
      else if (cfg.effect === 'blink') { T = 1 / (1.6 * sp); count = 12; }
      else if (cfg.effect === 'marquee') { const block = Math.max(2, Math.round(n / 3)); T = (n + block) / (7 * sp); count = n + block; }
      else if (cfg.effect === 'flow') { const tail = Math.max(3, Math.round(n / 2)); T = (n + tail + 2) / (6.5 * sp); count = 24; }
      else if (cfg.effect === 'rainbow') { T = 1 / (0.14 * sp); count = 20; }
      else if (cfg.effect === 'police') { T = 2 / (4 * sp); count = 8; }
      else if (cfg.effect === 'meteor') { const tail = Math.max(3, Math.round(n / 2)); T = (n + tail + 8) / (4.6 * sp); count = 24; }
      const frameMs = Math.max(20, Math.round((T / count) * 1000));
      let out = 'MODE=loop\nCOUNT=' + count + '\nFRAME_MS=' + frameMs + '\n';
      for (let k = 0; k < count; k++) {
        const t = (k * T) / count;
        out += 'F' + k + '="' + line(computeAwDims(computeLeds(t))) + '"\n';
      }
      return out;
    }
    if (cfg.content === 'clock') {
      const old = runtime.clockRatio;
      let out = 'MODE=clock\nCOUNT=60\nSLEEP=0.2\n';
      for (let sec = 0; sec < 60; sec++) {
        runtime.clockRatio = (sec + 0.5) / 60;
        out += 'F' + sec + '="' + line(computeAwDims(computeLeds(0))) + '"\n';
      }
      runtime.clockRatio = old;
      return out;
    }
    // 网速 / 信号 / 温度进度条：由页面每秒刷新当前帧；浏览器关闭后保持最后一帧
    return single(computeAwDims(computeLeds(nowSec())), 0.5);
  }

  async function syncDaemonFrames(force) {
    if (!hw.daemonReady || !hw.acquired || !cfg.hwLed || hw.mode !== 'i2c') return;
    if (hw.daemonBusy) return;
    let script = '';
    try { script = daemonFramesScript(); } catch (e) { return; }
    if (!force && script === hw.daemonFramesSig) return;
    hw.daemonBusy = true;
    try {
      const cmd = daemonFramesWriteCmd(script);
      const res = await callRootShell(cmd, 6000);
      if (res.ok) hw.daemonFramesSig = script;
    } catch (e) {
    } finally {
      hw.daemonBusy = false;
    }
  }

  async function acquireHwLed(silent) {
    if (hw.busy && !await waitHwIdle(2000)) return false;
    stopHwCalibration(true);
    if (!hw.probed) {
      const ok = await probeHwLed(true);
      if (!ok) {
        if (!silent) toast(hw.error || '真机 LED 探测失败', 'red');
        return false;
      }
    }
    const wantI2c = cfg.hwBackend !== 'sysfs' && hw.i2cAvailable;
    if (!wantI2c && !hw.channels.length) {
      hw.error = '没有可接管的真机 LED 通道';
      updateHwLedUI();
      if (!silent) toast(hw.error, 'red');
      return false;
    }
    hw.busy = true;
    try {
      const sys = saveSysfsChannels();
      const cmds = sys.cmds.slice();
      let savedI2c = null;
      if (wantI2c) {
        const aw = await callRootShell(
          'echo "AW_MODE0=$(i2cget -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + AW_REG_MODE0 + ')"; ' +
          'echo "AW_MODE1=$(i2cget -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + AW_REG_MODE1 + ')"; ' +
          'echo -n "AW_DIMS="; for r in $(seq 32 47); do i2cget -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' $r; done; echo',
          10000
        );
        if (!aw.ok) throw new Error(aw.error);
        savedI2c = parseAwProbe(aw.content);
        cmds.push('i2cset -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + AW_REG_MODE0 + ' 0x00 b');
        cmds.push('i2cset -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + AW_REG_MODE1 + ' 0x00 b');
        for (let ch = 0; ch < AW_DIM_COUNT; ch++) {
          cmds.push('i2cset -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + awDimReg(ch) + ' 0x00 b');
        }
      } else if (hw.enableChannel) {
        cmds.push('echo ' + hw.enableChannel.max + ' > ' + hw.enableChannel.path + '/brightness');
      }
      const res = await callRootShell(cmds.join('; '), 12000);
      if (!res.ok) throw new Error(res.error);
      hw.saved = sys.saved;
      hw.savedI2c = savedI2c;
      hw.mode = wantI2c ? 'i2c' : 'sysfs';
      hw.lastDims = new Array(AW_DIM_COUNT).fill(0);
      hw.acquired = true;
      hw.failCount = 0;
      hw.lastCmd = '';
      hw.error = '';
      hw.busy = false; // 先释放忙碌标志，确保首帧下发不被跳过
      updateHwLedUI();
      if (wantI2c) {
        try {
          if (await ensureDaemon()) {
            hw.savedI2c = await ensureOrigFile(hw.savedI2c);
            await syncDaemonFrames(true);
            await daemonHeartbeat(true);
          }
        } catch (e) {}
      }
      pushHwLed(computeLeds(nowSec()), true);
      if (!silent) toast(wantI2c
        ? '已接管 AW9523B 16 路通道，6 颗 LED 逐颗独立控制'
        : '已接管真机 LED（' + hw.channels.length + ' 通道分组）', 'green');
      return true;
    } catch (e) {
      hw.error = '接管失败：' + (e && e.message ? e.message : '未知错误');
      updateHwLedUI();
      if (!silent) toast(hw.error, 'red');
      return false;
    } finally {
      hw.busy = false;
    }
  }

  function sendRootShellKeepalive(cmd) {
    if (!cmd) return;
    try {
      const base = (typeof KANO_baseURL !== 'undefined' && KANO_baseURL) ? KANO_baseURL : '/api';
      const headers = (typeof common_headers !== 'undefined' && common_headers) ? Object.assign({}, common_headers) : {};
      headers['Content-Type'] = 'application/json';
      fetch(base + '/root_shell', {
        method: 'POST',
        headers,
        body: JSON.stringify({ command: cmd, timeout: 6000 }),
        keepalive: true
      }).catch(() => {});
    } catch (e) {}
  }

  function releaseHwLed(silent) {
    if (!hw.acquired && !hw.saved && !hw.savedI2c) return;
    const cmd = buildHwRestoreCommand();
    disableDaemon();
    hw.daemonReady = false;
    hw.daemonFramesSig = '';
    hw.lastHeartbeatAt = 0;
    hw.acquired = false;
    hw.mode = null;
    hw.saved = null;
    hw.savedI2c = null;
    hw.lastCmd = '';
    hw.lastDims = new Array(AW_DIM_COUNT).fill(0);
    sendRootShellKeepalive(cmd);
    updateHwLedUI();
    if (!silent) toast('已释放真机 LED 控制，恢复系统原状态', 'green');
  }

  function pushHwLed(leds, force) {
    if (!hw.acquired || hw.busy || !cfg.hwLed || hw.calRunning) return;
    const now = Date.now();
    const minGap = hw.mode === 'i2c' ? 90 : 60;
    if (!force && now - hw.lastSentAt < minGap) return;
    const dims = hw.mode === 'i2c' ? computeAwDims(leds) : null;
    const cmd = buildHwCommand(leds);
    if (!cmd || (cmd === hw.lastCmd && !force)) return;
    hw.lastSentAt = now;
    hw.lastCmd = cmd;
    hw.busy = true;
    callRootShell(cmd, 6000).then((res) => {
      if (res.ok) {
        hw.failCount = 0;
        hw.error = '';
        if (dims) hw.lastDims = dims;
      } else {
        hw.failCount++;
        hw.error = '下发失败：' + res.error;
        if (hw.failCount >= 3) {
          releaseHwLed(true);
          hw.error = '真机 LED 控制已断开：' + res.error;
          updateHwLedUI();
          toast('真机 LED 控制已断开，请重新接管', 'red');
        }
      }
      updateHwLedUI();
    }).catch(() => {}).finally(() => { hw.busy = false; });
  }

  // 逐通道扫光校准：依次单独点亮 AW9523B 0x20–0x2F，便于确认每颗 LED 对应哪一路
  function stopHwCalibration(restore) {
    if (hw.calTimer) { clearTimeout(hw.calTimer); hw.calTimer = 0; }
    const wasRunning = hw.calRunning;
    hw.calRunning = false;
    hw.calStep = -1;
    if (wasRunning && restore) {
      const savedI2c = hw.savedI2c;
      const savedSysfs = hw.saved;
      hw.acquired = false;
      hw.mode = null;
      hw.saved = null;
      hw.savedI2c = null;
      hw.lastDims = new Array(AW_DIM_COUNT).fill(0);
      let cmd = '';
      if (savedI2c) {
        cmd = 'i2cset -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + AW_REG_MODE0 + ' 0x' + savedI2c.mode0.toString(16).padStart(2, '0') + ' b; ' +
          'i2cset -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + AW_REG_MODE1 + ' 0x' + savedI2c.mode1.toString(16).padStart(2, '0') + ' b; ' +
          savedI2c.dims.map((v, ch) => 'i2cset -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + awDimReg(ch) + ' 0x' + v.toString(16).padStart(2, '0') + ' b').join('; ');
      }
      if (savedSysfs) {
        Object.keys(savedSysfs).forEach((name) => {
          const s = savedSysfs[name], p = '/sys/class/leds/' + name;
          if (s.trigger && s.trigger !== 'none') cmd += '; echo ' + s.trigger + ' > ' + p + '/trigger';
          cmd += '; echo ' + Number(s.brightness || 0) + ' > ' + p + '/brightness';
        });
      }
      sendRootShellKeepalive(cmd);
      cfg.hwLed = !!hw.calPrevLedOn;
      saveConfig();
      if (modalOpen) syncControls();
    }
    updateHwLedUI();
  }

  function calStepNext() {
    if (!hw.calRunning) return;
    hw.calStep++;
    if (hw.calStep >= AW_DIM_COUNT) {
      toast('扫光校准完成：请按亮起顺序填写 6 颗 LED 的通道映射', 'green');
      stopHwCalibration(true);
      return;
    }
    const dims = new Array(AW_DIM_COUNT).fill(0);
    dims[hw.calStep] = cfg.hwDimMax;
    const cmd = dims.map((v, ch) =>
      'i2cset -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + awDimReg(ch) + ' 0x' + v.toString(16).padStart(2, '0') + ' b'
    ).join('; ');
    callRootShell(cmd, 8000).then((res) => {
      if (!res.ok) {
        hw.error = '校准下发失败：' + res.error;
        stopHwCalibration(true);
        toast(hw.error, 'red');
        return;
      }
      hw.lastDims = dims;
      updateHwLedUI();
      hw.calTimer = setTimeout(calStepNext, 1100);
    });
  }

  async function startHwCalibration() {
    if (hw.calRunning) return;
    if (hw.busy && !await waitHwIdle(2000)) return;
    hw.calPrevLedOn = cfg.hwLed !== false;
    if (cfg.hwLed) {
      cfg.hwLed = false;
      saveConfig();
    }
    releaseHwLed(true);
    if (!hw.probed) {
      const ok = await probeHwLed(true);
      if (!ok) { toast(hw.error || '探测失败', 'red'); return; }
    }
    if (!hw.i2cAvailable) {
      toast('当前设备未探测到 AW9523B，无法逐通道校准', 'red');
      return;
    }
    hw.busy = true;
    try {
      const aw = await callRootShell(
        'echo "AW_MODE0=$(i2cget -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + AW_REG_MODE0 + ')"; ' +
        'echo "AW_MODE1=$(i2cget -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + AW_REG_MODE1 + ')"; ' +
        'echo -n "AW_DIMS="; for r in $(seq 32 47); do i2cget -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' $r; done; echo',
        10000
      );
      if (!aw.ok) throw new Error(aw.error);
      hw.savedI2c = parseAwProbe(aw.content);
      const sys = saveSysfsChannels();
      hw.saved = sys.saved;
      const init = sys.cmds.concat([
        'i2cset -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + AW_REG_MODE0 + ' 0x00 b',
        'i2cset -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + AW_REG_MODE1 + ' 0x00 b'
      ]);
      for (let ch = 0; ch < AW_DIM_COUNT; ch++) {
        init.push('i2cset -fy ' + AW_I2C_BUS + ' ' + AW_I2C_ADDR + ' ' + awDimReg(ch) + ' 0x00 b');
      }
      const res = await callRootShell(init.join('; '), 12000);
      if (!res.ok) throw new Error(res.error);
      hw.calRunning = true;
      hw.calStep = -1;
      hw.lastDims = new Array(AW_DIM_COUNT).fill(0);
      updateHwLedUI();
      toast('开始逐通道扫光（0–15，每路约 1.1 秒），请观察对应灯珠', 'green');
      calStepNext();
    } catch (e) {
      hw.error = '校准启动失败：' + (e && e.message ? e.message : '未知错误');
      stopHwCalibration(true);
      toast(hw.error, 'red');
    } finally {
      hw.busy = false;
    }
  }

  function updateHwLedUI() {
    const desc = document.getElementById('v50led-hw-desc');
    const btn = document.getElementById('v50led-hw-btn');
    const map = document.getElementById('v50led-hw-map');
    const cal = document.getElementById('v50led-hw-cal');
    const badges = [document.getElementById('v50led-hw-badge'), document.getElementById('v50led-ext-hw-badge')];
    if (desc) {
      if (hw.calRunning) {
        desc.textContent = '扫光校准中：当前点亮通道 ' + hw.calStep + '（0x' + (AW_DIM_FIRST + hw.calStep).toString(16) + '）';
      } else if (hw.acquired) {
        desc.textContent = hw.mode === 'i2c'
          ? 'AW9523B 16 路独立通道已接管，6 颗 LED 逐颗独立亮灭（差量下发）'
          : '已接管真机 LED（' + hw.channels.length + ' 个 sysfs 分组通道，约 15fps）';
      } else if (hw.error) {
        desc.textContent = hw.error;
      } else if (hw.probed && hw.i2cAvailable) {
        desc.textContent = '已探测到 AW9523B 16 路独立通道，尚未接管';
      } else if (hw.probed && hw.channels.length) {
        desc.textContent = '已探测到 ' + hw.channels.length + ' 个分组通道，尚未接管';
      } else {
        desc.textContent = '点击「探测并接管」让 6 颗真机 LED 逐颗跟随灯效 / 网速 / 信号变化';
      }
      desc.classList.toggle('is-error', !!hw.error && !hw.acquired);
    }
    if (btn) {
      btn.textContent = hw.calRunning ? '停止校准' : (hw.acquired ? '释放真机 LED' : '探测并接管真机 LED');
    }
    if (map) {
      map.textContent = hw.i2cAvailable
        ? 'LED 映射：' + normalizeHwChannelMap(cfg.hwChannelMap).map((g, i) => 'L' + (i + 1) + '=[' + g.join(',') + ']').join(' ')
        : (hw.channels.length ? ('sysfs：' + hw.channels.map((c) => c.name).join(' · ')) : '通道：未探测');
    }
    if (cal) {
      cal.textContent = hw.calRunning
        ? ('正在点亮通道 ' + hw.calStep + ' / 15（0x' + (AW_DIM_FIRST + hw.calStep).toString(16) + '），记下对应第几颗 LED')
        : '真机实测 16 路 = 6 白 + 5 红 + 5 蓝（无绿色芯片，绿色以白光近似）；可随时用「逐通道扫光校准」复核';
    }
    badges.forEach((badge) => {
      if (!badge) return;
      badge.textContent = hw.calRunning ? '扫光校准中' : (hw.acquired
        ? (hw.mode === 'i2c' ? '真机 LED 逐颗独立' : '真机 LED 已接管')
        : '虚拟灯带');
      badge.classList.toggle('is-on', hw.acquired || hw.calRunning);
    });
  }

  // ============================================================
  // 12. 入口按钮与 UTools-Beautifier（Web重构）集成
  //     - 单独安装：按钮挂到原生「功能列表」，页面重绘后自动补回
  //     - 安装 Web重构：按钮归入「扩展工具箱」；「扩展」分组内显示可折叠的
  //       V50-LED 灯带面板（不修改 Beautifier 首页）
  //     - 与两个插件的安装先后顺序无关
  // ============================================================
  function getNativeButtonHost() {
    return document.querySelector('.func_list_container .collapse_box.actions-buttons') ||
      document.querySelector('.func_list_container .actions-buttons') ||
      document.querySelector('.func_list_container .collapse_box') ||
      document.querySelector('.collapse_box');
  }

  function isInsideAnyToolbox(el) {
    if (!el || !el.closest) return false;
    return !!el.closest('#' + BEAUTIFIER_TOOLBOX_ID + ', #kn-toolbox-secondary-buttons, #toolbox_buttons, #secondary_menu_buttons');
  }

  function ensureMainButton() {
    if (!mainBtn) {
      const btn = document.createElement('button');
      btn.id = MAIN_BTN_ID;
      btn.type = 'button';
      btn.className = 'btn';
      btn.textContent = 'V50-LED 灯效';
      btn.title = 'V50-LED 虚拟灯带：灯效 / 网速 / 信号质量';
      btn.addEventListener('click', () => openModal());
      mainBtn = btn;
    }
    const btn = mainBtn;

    // 已被任一收纳工具箱接管（Web重构扩展工具箱 / UTools-Beautifier 收纳箱）→ 不再搬动
    if (btn.isConnected && isInsideAnyToolbox(btn)) return;

    const toolbox = document.getElementById(BEAUTIFIER_TOOLBOX_ID);
    if (toolbox) {
      if (btn.parentElement !== toolbox) {
        btn.classList.remove('v50led-fab', 'kn-home-function-hidden');
        btn.removeAttribute('data-kn-home-function-hidden');
        btn.removeAttribute('data-kn-native-function-baseline');
        btn.style.display = '';
        btn.classList.add('kn-toolbox-captured');
        toolbox.appendChild(btn);
        try {
          if (window.KanoWebOS && typeof window.KanoWebOS.applyToolboxRouting === 'function') {
            window.KanoWebOS.applyToolboxRouting();
          }
        } catch (e) {}
      }
      return;
    }

    const host = getNativeButtonHost();
    if (host) {
      if (btn.parentElement !== host) {
        btn.classList.remove('v50led-fab', 'kn-toolbox-captured', 'kn-home-function-hidden');
        btn.removeAttribute('data-kn-home-function-hidden');
        btn.removeAttribute('data-kn-native-function-baseline');
        btn.style.display = '';
        host.appendChild(btn);
      }
      return;
    }

    // 兜底：页面结构异常时先以左下角胶囊入口呈现，等原生列表出现后再归位
    if (btn.parentElement !== document.body) {
      btn.classList.add('v50led-fab');
      getPortal().appendChild(btn);
    }
  }

  function isBeautifierActive() {
    return !!(window.KanoWebOS || document.getElementById('kn-home-dashboard') || document.getElementById('kn-toolbox-wrapper'));
  }

  function getBeautifierGroup() {
    const active = document.querySelector('.kn-nav-btn.active[data-group]');
    return active ? active.getAttribute('data-group') : null;
  }

  function updateExtPanel() {
    if (!panelEl) return;
    if (extStatusEl) {
      const label = runtime.label || modeName();
      if (extStatusEl.textContent !== label) extStatusEl.textContent = label;
    }
    if (extWidgetBtn) {
      const text = cfg.enabled ? '隐藏灯带' : '显示灯带';
      if (extWidgetBtn.textContent !== text) extWidgetBtn.textContent = text;
    }
    if (extPowerBtn) {
      extPowerBtn.classList.toggle('is-on', !!cfg.ledOn);
      extPowerBtn.setAttribute('aria-checked', cfg.ledOn ? 'true' : 'false');
      const tip = cfg.ledOn ? 'LED 开关：点击关闭 LED' : 'LED 开关：点击开启 LED';
      if (extPowerBtn.title !== tip) extPowerBtn.title = tip;
      if (extPowerLabel) {
        const text = cfg.ledOn ? 'LED 开' : 'LED 关';
        if (extPowerLabel.textContent !== text) extPowerLabel.textContent = text;
      }
    }
  }

  function applyExtCollapse() {
    if (!panelEl) return;
    const collapsed = !!cfg.panelCollapsed;
    panelEl.classList.toggle('is-collapsed', collapsed);
    if (extToggleBtn) {
      const text = collapsed ? '展开 ▸' : '收起 ▾';
      if (extToggleBtn.textContent !== text) extToggleBtn.textContent = text;
      extToggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    }
    const head = panelEl.querySelector('#v50led-ext-head');
    if (head) head.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  }

  function syncExtControls() {
    if (!panelEl) return;
    const qa = (sel) => Array.prototype.slice.call(panelEl.querySelectorAll(sel));
    qa('[data-ext-content]').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-ext-content') === cfg.content));
    qa('[data-ext-effect]').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-ext-effect') === cfg.effect));
    const effectRow = panelEl.querySelector('#v50led-ext-effect-row');
    if (effectRow) effectRow.style.display = cfg.content === 'effect' ? '' : 'none';
    qa('[data-ext-bind]').forEach((el) => {
      const k = el.getAttribute('data-ext-bind');
      if (k === 'color' || k === 'color2') {
        if (el.value !== cfg[k]) el.value = cfg[k];
      } else if (k === 'brightnessPct') {
        const v = String(Math.round(cfg.brightness * 100));
        if (el.value !== v) el.value = v;
      } else if (k === 'speedPct') {
        const v = String(Math.round(cfg.speed * 100));
        if (el.value !== v) el.value = v;
      }
    });
    qa('[data-ext-val]').forEach((el) => {
      const k = el.getAttribute('data-ext-val');
      if (k === 'brightnessPct') el.textContent = Math.round(cfg.brightness * 100) + '%';
      else if (k === 'speedPct') el.textContent = Number(cfg.speed).toFixed(2) + '×';
    });
  }

  function buildExtPanel() {
    const el = document.createElement('section');
    el.id = EXT_PANEL_ID;
    el.setAttribute('aria-label', 'V50-LED 灯带');
    const contentChips = CONTENTS.map((c) =>
      '<button type="button" class="v50led-ext-chip" data-ext-content="' + c.id + '" title="' + c.desc + '">' + c.name + '</button>'
    ).join('');
    const effectChips = EFFECTS.filter((e) => e.id !== 'off').map((e) =>
      '<button type="button" class="v50led-ext-chip" data-ext-effect="' + e.id + '" title="' + e.desc + '">' + e.name + '</button>'
    ).join('');
    el.innerHTML =
      '<div class="v50led-ext-head" id="v50led-ext-head" role="button" tabindex="0" aria-expanded="true" title="点击展开 / 收起">' +
        '<span class="v50led-ext-badge">LED</span>' +
        '<span class="v50led-ext-title">V50-LED 灯带</span>' +
        '<span class="v50led-ext-status" id="v50led-ext-status">—</span>' +
        '<span class="v50led-hw-tag" id="v50led-ext-hw-badge">虚拟灯带</span>' +
        '<span class="v50led-ext-spacer"></span>' +
        '<button type="button" class="v50led-ext-power is-on" data-ext-act="power" id="v50led-ext-power-btn" role="switch" aria-checked="true" title="LED 开关：点击关闭 LED">' +
          '<span class="v50led-ext-power-track"><span class="v50led-ext-power-knob"></span></span>' +
          '<span class="v50led-ext-power-label" id="v50led-ext-power-label">LED 开</span>' +
        '</button>' +
        '<button type="button" class="v50led-ext-btn primary" data-ext-act="console">控制台</button>' +
        '<button type="button" class="v50led-ext-btn" data-ext-act="widget" id="v50led-ext-widget-btn">隐藏灯带</button>' +
        '<button type="button" class="v50led-ext-toggle" data-ext-act="collapse" id="v50led-ext-toggle" aria-expanded="true">收起 ▾</button>' +
      '</div>' +
      '<div class="v50led-ext-body" id="v50led-ext-body">' +
        '<canvas id="v50led-ext-canvas" title="点击打开 V50-LED 控制台"></canvas>' +
        '<div class="v50led-ext-row">' +
          '<span class="v50led-ext-label">显示内容</span>' +
          '<div class="v50led-ext-chips">' + contentChips + '</div>' +
        '</div>' +
        '<div class="v50led-ext-row" id="v50led-ext-effect-row">' +
          '<span class="v50led-ext-label">灯效模式</span>' +
          '<div class="v50led-ext-chips">' + effectChips + '</div>' +
        '</div>' +
        '<div class="v50led-ext-row">' +
          '<span class="v50led-ext-label">颜色</span>' +
          '<div class="v50led-ext-chips">' +
            '<input type="color" class="v50led-ext-color" data-ext-bind="color" title="主色" aria-label="主色">' +
            '<input type="color" class="v50led-ext-color" data-ext-bind="color2" title="副色" aria-label="副色">' +
            '<label class="v50led-ext-slider">亮度<input type="range" min="15" max="100" step="1" data-ext-bind="brightnessPct" aria-label="亮度"><span class="v50led-ext-val" data-ext-val="brightnessPct">90%</span></label>' +
            '<label class="v50led-ext-slider">速度<input type="range" min="25" max="300" step="5" data-ext-bind="speedPct" aria-label="速度"><span class="v50led-ext-val" data-ext-val="speedPct">1.00×</span></label>' +
          '</div>' +
        '</div>' +
        '<div class="v50led-ext-row">' +
          '<span class="v50led-ext-hint">V50 硬件固定 6 颗 LED · 更多设置（进度条颜色 / 数据源 / 设备物理指示灯）请打开控制台</span>' +
        '</div>' +
      '</div>';

    const toggleCollapse = () => {
      cfg.panelCollapsed = !cfg.panelCollapsed;
      saveConfig();
      applyExtCollapse();
    };

    const head = el.querySelector('#v50led-ext-head');
    head.addEventListener('click', (e) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      const actEl = t.closest('[data-ext-act]');
      if (actEl) {
        const act = actEl.getAttribute('data-ext-act');
        if (act === 'console') openModal();
        else if (act === 'widget') toggleWidgetVisible();
        else if (act === 'power') toggleLedPower();
        else if (act === 'collapse') toggleCollapse();
        return;
      }
      toggleCollapse();
    });
    head.addEventListener('keydown', (e) => {
      if (e.target !== head) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleCollapse(); }
    });

    el.addEventListener('click', (e) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      if (t.id === 'v50led-ext-canvas') { openModal(); return; }
      const contentBtn = t.closest('[data-ext-content]');
      if (contentBtn) { cfg.content = contentBtn.getAttribute('data-ext-content'); cfg.ledOn = true; afterChange(); return; }
      const effectBtn = t.closest('[data-ext-effect]');
      if (effectBtn) {
        const eff = effectBtn.getAttribute('data-ext-effect');
        cfg.effect = eff;
        if (eff !== 'off') cfg.lastEffect = eff;
        cfg.ledOn = true;
        if (cfg.content !== 'effect') cfg.content = 'effect';
        afterChange();
        return;
      }
    });
    el.addEventListener('input', (e) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      const bind = t.getAttribute && t.getAttribute('data-ext-bind');
      if (!bind) return;
      applyBind(bind, t);
      syncExtControls();
    });

    panelEl = el;
    extCanvas = el.querySelector('#v50led-ext-canvas');
    extStatusEl = el.querySelector('#v50led-ext-status');
    extWidgetBtn = el.querySelector('#v50led-ext-widget-btn');
    extToggleBtn = el.querySelector('#v50led-ext-toggle');
    extPowerBtn = el.querySelector('#v50led-ext-power-btn');
    extPowerLabel = el.querySelector('#v50led-ext-power-label');
  }

  function ensureExtPanel() {
    const container = document.querySelector('.container');
    const nav = document.querySelector('.kn-nav-btn[data-group="extensions"]');
    if (!container || !nav || !isBeautifierActive()) {
      if (panelEl) { try { panelEl.remove(); } catch (e) {} }
      panelEl = null; extCanvas = null; extStatusEl = null; extWidgetBtn = null; extToggleBtn = null; extPowerBtn = null; extPowerLabel = null;
      return;
    }
    if (!panelEl) buildExtPanel();
    if (panelEl.parentElement !== container) container.appendChild(panelEl);
    panelEl.style.display = getBeautifierGroup() === 'extensions' ? '' : 'none';
    applyExtCollapse();
    syncExtControls();
    updateExtPanel();
  }

  function syncTheme() {
    const light = document.documentElement.classList.contains('kn-theme-light');
    if (widget) widget.classList.toggle('v50led-light', light);
    if (modal) modal.classList.toggle('v50led-light', light);
    if (ledPopup.el) ledPopup.el.classList.toggle('is-light', light);
  }

  function syncBeautifierIntegration() {
    ensureMainButton();
    if (isBeautifierActive()) ensureExtPanel();
    else if (panelEl) {
      try { panelEl.remove(); } catch (e) {}
      panelEl = null; extCanvas = null; extStatusEl = null; extWidgetBtn = null; extToggleBtn = null; extPowerBtn = null; extPowerLabel = null;
    }
    syncTheme();
  }

  // ============================================================
  // 13. 渲染循环 / 标签刷新
  // ============================================================
  function updateLabels() {
    computeRuntime();
    if (wLabelEl) wLabelEl.textContent = cfg.widget.showLabel ? runtime.label : '';
    if (wModeEl) wModeEl.textContent = cfg.ledOn ? modeName() : '已关闭';
    if (liveDot) {
      liveDot.classList.toggle('is-off', !cfg.ledOn);
      liveDot.classList.toggle('is-wait', cfg.ledOn && needsData() && !runtime.available);
    }
    if (wPowerBtn) {
      wPowerBtn.classList.toggle('is-on', !!cfg.ledOn);
      wPowerBtn.title = cfg.ledOn ? '关闭 LED' : '开启 LED';
      wPowerBtn.setAttribute('aria-pressed', cfg.ledOn ? 'true' : 'false');
    }
    if (previewLabelEl) previewLabelEl.textContent = runtime.label;
    if (previewHintEl) {
      let hint;
      if (!cfg.ledOn) hint = '已关闭';
      else if ((cfg.content === 'effect' && cfg.effect === 'temp') || cfg.content === 'temp') {
        hint = thermal.temp === null ? '等待温度…' : ('温控 ' + thermal.temp.toFixed(1) + '℃');
      } else hint = needsData() ? (runtime.available ? '实时数据' : '等待数据…') : '实时预览';
      if (previewHintEl.textContent !== hint) previewHintEl.textContent = hint;
    }
    updateThermalUI();
    updateExtPanel();
  }

  // 统一节拍：前台渲染预览 + 刷新标签；真机 LED 不受页面可见性影响，始终按灯效下发
  function tick(ts) {
    const t = (typeof ts === 'number' ? ts : performance.now()) / 1000;
    if (document.hidden) {
      computeRuntime(); // 后台只算数据（网速 / 信号 / 温度 → 进度条），不碰 DOM
    } else {
      if (isWidgetVisible() && widgetCanvas) renderStrip(widgetCanvas, t);
      if (modalOpen && previewCanvas) renderStrip(previewCanvas, t);
      if (extCanvas && extCanvas.isConnected && extCanvas.clientWidth > 2) renderStrip(extCanvas, t);
    }
    if (hw.acquired && cfg.hwLed) pushHwLed(computeLeds(t), false);
    if (hw.daemonReady && hw.acquired && cfg.hwLed) daemonHeartbeat(false);
    if (!document.hidden && ts - lastLabelAt > 180) {
      lastLabelAt = ts;
      updateLabels();
    }
  }

  function loop(ts) {
    rafId = requestAnimationFrame(loop);
    const now = Date.now();
    const gap = now - lastTickAt;
    lastTickAt = now;
    // rAF 恢复（回到前台）→ 停掉后台节拍器
    if (bg.started && !document.hidden && gap < 200) stopBgTicker();
    if (ts - lastFrame < 30) return; // 约 33fps，降低设备负载
    lastFrame = ts;
    tick(ts);
  }

  // ---------- 后台保活（v2.2.1）----------
  // 页面隐藏 / 最小化 / 锁屏 / 窗口被遮挡时浏览器会暂停 rAF，主线程定时器也会被节流。
  // 这里用 Worker 节拍器（独立线程，受节流影响小）继续按 ~90ms 推进灯效并每秒拉一次数据；
  // Worker 被 CSP 拦截时退回主线程 setTimeout 链（后台最低约 1s 一跳，灯效仍在推进）。
  function bgBeat(fromWorker) {
    if (!bg.started) return;
    const now = Date.now();
    if (!document.hidden && now - lastTickAt < 150) return; // rAF 还在正常跑（前台），不重复驱动
    if (!fromWorker && now - bg.lastBeat < 400) return; // Worker 正常时主线程兜底不重复触发
    bg.lastBeat = now;
    tick(performance.now());
    if (now - bg.lastPoll >= 1000) {
      bg.lastPoll = now;
      poll();
      pollThermal(false);
    }
  }

  function startBgTicker() {
    if (bg.started) return;
    bg.started = true;
    bg.lastBeat = 0;
    bg.lastPoll = Date.now();
    try {
      const src = 'var id=0;onmessage=function(e){var d=e.data||{};if(d.cmd==="start"){clearInterval(id);id=setInterval(function(){postMessage(1);},d.ms||90);}else{clearInterval(id);}};';
      bg.workerUrl = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      bg.worker = new Worker(bg.workerUrl);
      bg.worker.onmessage = function () { bgBeat(true); };
      bg.worker.postMessage({ cmd: 'start', ms: 90 });
    } catch (e) { bg.worker = null; }
    const chain = () => {
      if (!bg.started) { bg.fallbackTimer = 0; return; }
      bg.fallbackTimer = setTimeout(() => { bgBeat(false); chain(); }, 250);
    };
    chain();
  }

  function stopBgTicker() {
    if (!bg.started) return;
    bg.started = false;
    if (bg.fallbackTimer) { clearTimeout(bg.fallbackTimer); bg.fallbackTimer = 0; }
    if (bg.worker) {
      try { bg.worker.postMessage({ cmd: 'stop' }); bg.worker.terminate(); } catch (e) {}
      bg.worker = null;
    }
    if (bg.workerUrl) { try { URL.revokeObjectURL(bg.workerUrl); } catch (e) {} bg.workerUrl = ''; }
  }

  // 看门狗：rAF 停摆（隐藏 / 遮挡 / 被浏览器冻结）超过 350ms 就拉起后台节拍器
  function bgWatchdog() {
    if (!bg.started && Date.now() - lastTickAt > 350) startBgTicker();
  }

  // ============================================================
  // 14. 启动 / 销毁
  // ============================================================
  const onKeyDown = (e) => {
    if (e.key !== 'Escape') return;
    if (ledPopup.idx >= 0) { closeLedPopup(); return; }
    if (modalOpen) closeModal();
  };
  const onDocMouseDown = (e) => {
    if (ledPopup.idx < 0 || !ledPopup.el) return;
    const t = e.target;
    if (t instanceof Element && (ledPopup.el.contains(t) || t === previewCanvas || t === widgetCanvas)) return;
    closeLedPopup();
  };
  const onResize = () => {
    if (isWidgetVisible()) placeWidget();
  };
  // 切换 Beautifier 顶栏分组时立即同步「扩展」面板显隐（兜底由 1s 定时器处理）
  const onDocClick = (e) => {
    const t = e.target;
    if (t instanceof Element && t.closest && t.closest('.kn-nav-btn')) {
      setTimeout(ensureExtPanel, 60);
    }
  };
  // 离开页面 / 切后台：立刻把配置落盘（覆盖 120ms 防抖窗口），并拉起后台节拍器让灯效继续跑
  const onVisibilityChange = () => {
    if (document.hidden) {
      persistNow();
      startBgTicker();
    } else {
      lastFrame = 0;
      lastTickAt = Date.now();
      tick(performance.now());
      poll();
    }
  };
  const onPageHide = () => { persistNow(); handoffToDaemon(); };

  function start() {
    injectStyle();
    buildWidget();
    buildModal();
    syncBeautifierIntegration();
    applyWidgetStyle();
    syncControls();
    updateLabels();
    updateHwLedUI();

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('click', onDocClick, true);
    document.addEventListener('mousedown', onDocMouseDown, true);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('resize', onResize);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onPageHide);

    pollTimer = setInterval(() => { syncBeautifierIntegration(); poll(); pollThermal(false); syncDaemonFrames(false); }, 1000);
    bgWatchdogTimer = setInterval(bgWatchdog, 500);
    lastTickAt = Date.now();
    poll();
    pollThermal(true);
    rafId = requestAnimationFrame(loop);
    if (cfg.hwLed) {
      setTimeout(() => {
        if (cfg.hwLed) probeHwLed(true).then((ok) => { if (ok && cfg.hwLed) acquireHwLed(true); });
      }, 1200);
    }

    console.log('[V50LED] v' + VERSION + ' 已加载');
  }

  function destroy() {
    persistNow();
    stopBgTicker();
    stopHwCalibration(true);
    releaseHwLed(true);
    cancelAnimationFrame(rafId);
    clearInterval(pollTimer);
    clearInterval(bgWatchdogTimer);
    clearTimeout(saveTimer);
    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('click', onDocClick, true);
    document.removeEventListener('mousedown', onDocMouseDown, true);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('beforeunload', onPageHide);
    closeLedPopup();
    [WIDGET_ID, MODAL_ID, STYLE_ID, MAIN_BTN_ID, EXT_PANEL_ID, 'v50led-led-popup', PORTAL_ID].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.remove();
    });
    ledPopup.el = null; ledPopup.wheel = null; ledPopup.idx = -1;
    panelEl = null; extCanvas = null; extStatusEl = null; extWidgetBtn = null; extToggleBtn = null; extPowerBtn = null; extPowerLabel = null;
    if (window.V50LED) { try { delete window.V50LED; } catch (e) { window.V50LED = undefined; } }
  }

  // ============================================================
  // 15. 公开 API
  // ============================================================
  window.V50LED = {
    version: VERSION,
    open: openModal,
    close: closeModal,
    showWidget() { cfg.enabled = true; persistNow(); applyWidgetStyle(); if (modalOpen) syncControls(); updateLabels(); },
    hideWidget() { cfg.enabled = false; persistNow(); applyWidgetStyle(); if (modalOpen) syncControls(); updateLabels(); },
    toggleWidget: toggleWidgetVisible,
    setLedOn(on) { setLedOn(on, { silent: true }); },
    toggleLed() { toggleLedPower(); },
    getConfig() { return deepClone(cfg); },
    setConfig(patch) {
      if (!patch || typeof patch !== 'object') return;
      Object.keys(patch).forEach((k) => {
        if (k === 'widget' && patch.widget && typeof patch.widget === 'object') {
          Object.keys(patch.widget).forEach((wk) => { if (wk in DEFAULTS.widget) cfg.widget[wk] = patch.widget[wk]; });
        } else if (k in DEFAULTS) {
          cfg[k] = patch[k];
        }
      });
      cfg.ledCount = LED_COUNT;
      cfg.hwChannelMap = normalizeHwChannelMap(cfg.hwChannelMap);
      cfg.hwDimMax = clamp(Number(cfg.hwDimMax) || DEFAULTS.hwDimMax, 32, 255);
      cfg.leds = normalizeLeds(cfg.leds);
      cfg.maskL5 = cfg.maskL5 !== false;
      cfg.tempControl = cfg.tempControl !== false;
      cfg.tempLow = clamp(Number(cfg.tempLow) || DEFAULTS.tempLow, 20, 90);
      cfg.tempHigh = clamp(Number(cfg.tempHigh) || DEFAULTS.tempHigh, cfg.tempLow + 1, 110);
      cfg.tempColorLow = safeHex(cfg.tempColorLow, DEFAULTS.tempColorLow);
      cfg.tempColorMid = safeHex(cfg.tempColorMid, DEFAULTS.tempColorMid);
      cfg.tempColorHigh = safeHex(cfg.tempColorHigh, DEFAULTS.tempColorHigh);
      cfg.tempBlink = cfg.tempBlink !== false;
      cfg.tempBlinkSec = clamp(Number(cfg.tempBlinkSec) || DEFAULTS.tempBlinkSec, 0.15, 3);
      cfg.tempPollSec = clamp(Number(cfg.tempPollSec) || DEFAULTS.tempPollSec, 2, 60);
      cfg.tempMaxRange = clamp(Number(cfg.tempMaxRange) || DEFAULTS.tempMaxRange, 40, 120);
      evalThermal();
      hw.lastCmd = '';
      persistNow();
      applyWidgetStyle();
      syncControls();
      refreshBadges();
      updateThermalUI();
      updateLabels();
      if (cfg.ledOn) poll();
    },
    refresh: poll,
    // v2.2.1：后台保活 / 配置落盘诊断
    getRuntimeStatus() {
      return {
        version: VERSION,
        hidden: !!document.hidden,
        bgTicker: bg.started,
        lastTickAt: lastTickAt,
        lastBeat: bg.lastBeat,
        hwAcquired: !!hw.acquired,
        hwLastSentAt: hw.lastSentAt,
        hwLastCmd: hw.lastCmd,
        ledOn: !!cfg.ledOn
      };
    },
    refreshTemp() { return pollThermal(true); },
    getThermalStatus() {
      return {
        temp: thermal.temp,
        zones: thermal.zones.map((z) => ({ type: z.type, temp: z.temp })),
        level: thermal.level,
        color: thermalColor(),
        source: thermal.source,
        error: thermal.error,
        lastAt: thermal.lastAt,
        control: !!cfg.tempControl,
        low: cfg.tempLow,
        high: cfg.tempHigh,
        blink: !!cfg.tempBlink,
        blinkSec: cfg.tempBlinkSec,
        colors: { low: cfg.tempColorLow, mid: cfg.tempColorMid, high: cfg.tempColorHigh }
      };
    },
    setLed(index, patch) {
      setLedItem(Number(index), patch || {});
      return normalizeLeds(cfg.leds);
    },
    setLeds(list) {
      cfg.leds = normalizeLeds(list);
      ensureManualMode();
      afterChange();
      return normalizeLeds(cfg.leds);
    },
    getLeds() { return normalizeLeds(cfg.leds); },
    getFrame() {
      return computeLeds(nowSec()).map((l) => ({ c: l.c.slice(), a: l.a, masked: !!l.masked }));
    },
    probeHwLed() { return probeHwLed(false); },
    acquireHwLed() { return acquireHwLed(false); },
    releaseHwLed() { releaseHwLed(false); },
    getHwLedStatus() {
      return {
        backend: hw.backend,
        mode: hw.mode,
        probed: hw.probed,
        i2cAvailable: hw.i2cAvailable,
        acquired: hw.acquired,
        calibrating: hw.calRunning,
        daemon: hw.daemonReady,
        channels: hw.channels.map((c) => c.name),
        channelMap: normalizeHwChannelMap(cfg.hwChannelMap),
        dimMax: cfg.hwDimMax,
        lastCmd: hw.lastCmd.slice(0, 240),
        busy: hw.busy,
        failCount: hw.failCount,
        error: hw.error
      };
    },
    setHwChannelMap(map) {
      cfg.hwChannelMap = normalizeHwChannelMap(map);
      cfg.hwBackend = 'i2c';
      hw.lastCmd = '';
      persistNow();
      if (modalOpen) syncControls();
      updateHwLedUI();
      if (hw.acquired) {
        releaseHwLed(true);
        if (cfg.hwLed) acquireHwLed(true);
      }
      return normalizeHwChannelMap(cfg.hwChannelMap);
    },
    startHwCalibration() { return startHwCalibration(); },
    stopHwCalibration() { stopHwCalibration(true); },
    destroy
  };

  // 等 DOM 就绪后启动（正常由 main.js 注入时 DOM 已就绪）
  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
//</script>
