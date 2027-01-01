(() => {
  // On-demand in-browser Python stdlib runner powered by Pyodide (0 KB upfront payload).
  const PYODIDE_BASE = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";
  const LOAD_TIMEOUT_MS = 25000;
  let pyodidePromise = null;

  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      if (typeof window.loadPyodide === "function") {
        resolve();
        return;
      }
      const existing = document.querySelector(`script[data-pyodide-loader="1"]`);
      if (existing) {
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener("error", () => reject(new Error("Pyodide 脚本加载失败")), { once: true });
        return;
      }
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.dataset.pyodideLoader = "1";
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("无法连接 Pyodide CDN，请检查网络或使用本地下载 / Colab 试跑。"));
      document.head.appendChild(script);
    });
  }

  async function ensureRuntime(onStatus) {
    if (pyodidePromise) return pyodidePromise;
    onStatus?.("首次试跑正在按需加载浏览器 Python 运行时（约 6MB，后续秒开）...");
    pyodidePromise = (async () => {
      const timeout = new Promise((_, reject) => {
        setTimeout(() => reject(new Error("加载超时（>25s），网络受限时可点击「下载 .py」本地 1 秒复现。")), LOAD_TIMEOUT_MS);
      });
      await Promise.race([loadScriptOnce(`${PYODIDE_BASE}pyodide.js`), timeout]);
      if (typeof window.loadPyodide !== "function") {
        throw new Error("浏览器未能初始化 Pyodide 接口。");
      }
      onStatus?.("正在初始化 Python 标准库沙箱...");
      return await Promise.race([window.loadPyodide({ indexURL: PYODIDE_BASE }), timeout]);
    })();
    try {
      return await pyodidePromise;
    } catch (err) {
      pyodidePromise = null;
      throw err;
    }
  }

  async function runPython(code, onStatus) {
    const pyodide = await ensureRuntime(onStatus);
    onStatus?.("正在沙箱中执行实验脚本...");
    const t0 = performance.now();
    pyodide.globals.set("__bdf_user_code__", String(code || ""));
    const runner = `
import io, contextlib, traceback
_buf_out, _buf_err = io.StringIO(), io.StringIO()
_ok = True
with contextlib.redirect_stdout(_buf_out), contextlib.redirect_stderr(_buf_err):
    try:
        exec(__bdf_user_code__, {"__name__": "__main__"})
    except Exception:
        _ok = False
        traceback.print_exc()
(_ok, _buf_out.getvalue(), _buf_err.getvalue())
`;
    const pyResult = await pyodide.runPythonAsync(runner);
    const [ok, stdout, stderr] = pyResult.toJs ? pyResult.toJs() : [false, "", "执行结果解析失败"];
    if (pyResult && typeof pyResult.destroy === "function") pyResult.destroy();
    const elapsedMs = Math.max(1, Math.round(performance.now() - t0));
    return {
      ok: Boolean(ok),
      stdout: String(stdout || ""),
      stderr: String(stderr || ""),
      elapsedMs,
    };
  }

  window.ForgePyRunner = {
    isReady: () => Boolean(pyodidePromise),
    runPython,
  };
})();
