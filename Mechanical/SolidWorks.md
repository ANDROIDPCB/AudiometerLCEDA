# 在 SOLIDWORKS 2025 中生成装配

在仓库根目录用 64 位 Windows PowerShell 或 PowerShell 7 运行。需要已安装并可正常启动的 SOLIDWORKS 2025、GB 零件和装配模板、.NET Framework 4.x 编译器。默认模板来自 `%ProgramData%\SOLIDWORKS\SOLIDWORKS 2025\templates`，也可用 `-TemplateDir` 指向含 `gb_part.prtdot`、`gb_assembly.asmdot` 的目录。先保存并退出现有 SOLIDWORKS 会话。脚本检测到任何已运行实例都会停止。

```powershell
.\Mechanical\scripts\build_sw.ps1 -InputDir Mechanical\STEP -OutputDir Mechanical\SolidWorks -Colors Mechanical\colors.json
```

- 输入目录仅放共用 PCB 坐标的单件 `*.step`，每个文件一个闭合实体。整体装配和试装参考体放在此目录之外。可选配色 JSON 用无扩展名的文件名映射到 `#RRGGBB`。
- 输出目录须为空或尚未创建。每次重建可改用新的空子目录。生成的 `Pocket.SLDASM` 与同目录各 `.SLDPRT` 一起移动。打开装配时让 SOLIDWORKS 解析该目录的零件。
- 脚本在 `build/swtest/` 下的独立临时目录编译 C# 并载入 STEP 副本。它保留本机 3D Interconnect 设置，将每个导入实体复制到新零件，再用公共原点固定装配。零件含可继续加工的导入实体。修改尺寸时应编辑上游参数并重新生成 STEP，手工增加的特征不会同步到上游。
- `verification.json` 记录重开检查结果、各零件体积与形心、独立实体检查、外部引用、组件固定状态和装配干涉。载入警告 32 代表需要重建。脚本执行完整重建、保存并重新打开，若仍有 32 则再次执行重建，保留每次警告与重建后的状态。其它载入警告、重建失败、实体缺失、路径或坐标异常都会停止生成。
- 检测干涉时不把共面接触算作实体重叠，发现干涉会写入报告并返回非零状态。检测只覆盖输入目录中的零件。须另行核对 PCB、线束、电池、按键行程和实物间隙。
- 原生文件可能含本机用户名和路径，默认输出目录不进入 Git。发布用 STEP 与生成脚本可以重建同一套实体。

API 参考可查 [导入第三方几何](https://help.solidworks.com/2025/English/api/sldworksapi/SOLIDWORKS.Interop.sldworks~SOLIDWORKS.Interop.sldworks.ISldWorks~LoadFile4.html)、[组件坐标变换](https://help.solidworks.com/2025/English/api/sldworksapi/SOLIDWORKS.Interop.sldworks~SOLIDWORKS.Interop.sldworks.IAssemblyDoc~AddComponents3.html) 和 [完整重建](https://help.solidworks.com/2025/english/api/sldworksapi/SolidWorks.Interop.sldworks~SolidWorks.Interop.sldworks.IModelDoc2~ForceRebuild3.html)。
