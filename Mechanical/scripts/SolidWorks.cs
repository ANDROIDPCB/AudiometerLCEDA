// SOLIDWORKS 2025, .NET Framework 4.x. Geometry is expressed in the common PCB frame.
// The source STEP may be linked by 3D Interconnect. Copy only its solid into a new
// native part. No import preferences or persistent SOLIDWORKS options are changed.
using System;
using System.IO;
using System.Linq;
using System.Globalization;
using System.Diagnostics;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using SolidWorks.Interop.sldworks;

internal static class PocketSW {
    const int Part = 1, Assembly = 2, Silent = 1, Solid = 0, Sheet = 1;
    static readonly double[] Identity = {1,0,0, 0,1,0, 0,0,1, 0,0,0, 1,0,0,0};
    static readonly StringComparer IgnoreCase = StringComparer.OrdinalIgnoreCase;
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer();
    static ISldWorks sw;
    static string templates, work, destination;
    static readonly HashSet<string> createdTitles = new HashSet<string>(IgnoreCase);
    static readonly List<object> regeneration = new List<object>();
    static Dictionary<string,string> colors = new Dictionary<string,string>(IgnoreCase);

    static void Require(bool condition, string reason) {
        if (!condition) throw new InvalidOperationException(reason);
    }

    static object[] Items(object data) {
        return (object[])data ?? new object[0];
    }

    static ModelDoc2 New(string template) {
        var path = Path.Combine(templates, template);
        var model = (ModelDoc2)sw.NewDocument(path, 0, 0, 0);
        Require(model != null, "Cannot create a document from " + template);
        createdTitles.Add(model.GetTitle());
        return model;
    }

    static void Save(ModelDoc2 model, string path) {
        Require(!File.Exists(path), "Refusing to overwrite " + path);
        model.ClearSelection2(true);
        model.ForceRebuild3(false);
        model.ShowNamedView2("", 7); // swIsometricView
        model.ViewZoomtofit2();
        int err = 0, warnings = 0;
        bool ok = model.Extension.SaveAs(path, 0, Silent, null, ref err, ref warnings);
        Console.WriteLine("Save {0}: errors={1} warnings={2}", Path.GetFileName(path), err, warnings);
        Require(ok && err == 0 && warnings == 0 && new FileInfo(path).Length > 0, "Save failed or warned.");
    }

    static ModelDoc2 Reopen(string file, int docType, bool canRebuild = true) {
        int err = 0, warnings = 0;
        Require(sw.GetDocumentCount() == 0, "A document is still loaded before reopening.");
        int flags = Silent | (docType == Assembly ? 64 : 0); // Override default lightweight mode.
        var model = sw.OpenDoc6(file, docType, flags, "", ref err, ref warnings);
        Console.WriteLine("Reopen {0}: errors={1} warnings={2}", Path.GetFileName(file), err, warnings);
        Require(model != null && err == 0, "Open failed.");
        Require(IgnoreCase.Equals(model.GetPathName(), file), "Reopened path mismatch.");
        if (warnings == 32) { // swFileLoadWarning_NeedsRegen
            int before = model.Extension.NeedsRebuild2;
            bool rebuilt = model.ForceRebuild3(false);
            int after = model.Extension.NeedsRebuild2;
            Console.WriteLine("Regenerate {0}, state {1} -> {2}, success={3}", Path.GetFileName(file), before, after, rebuilt);
            regeneration.Add(new { file = Path.GetFileName(file), warning = warnings,
                before = before, after = after, rebuilt = rebuilt });
            Require(after == 0 && rebuilt, "Regeneration failed.");
            if (canRebuild) {
                warnings = 0;
                Require(model.Save3(Silent,ref err,ref warnings) && err == 0 && warnings == 0,
                    "Save after regeneration failed or warned.");
                sw.CloseDoc(model.GetTitle());
                return Reopen(file, docType, false);
            }
            return model;
        }
        Require(warnings == 0, "Open returned warnings.");
        return model;
    }

    static Body2 SingleBody(ModelDoc2 model) {
        var part = model as PartDoc;
        Require(part != null, "STEP must contain a single part.");
        object[] bodies = Items((object)part.GetBodies2(Solid, false));
        Require(bodies.Length == 1 && Items((object)part.GetBodies2(Sheet, false)).Length == 0,
                "Expected exactly one solid and no sheet bodies.");
        return (Body2)bodies[0];
    }

    static double[] Measure(Body2 body) {
        double[] mass = (double[])body.GetMassProperties(1.0);
        Require(mass != null && mass.Length > 3 && mass[3] > 0, "Non-positive volume.");
        return new double[]{mass[0]*1e3, mass[1]*1e3, mass[2]*1e3, mass[3]*1e9};
    }

    static void SameMeasurements(double[] original, double[] after) {
        for (int i=0; i<4; ++i)
            Require(Math.Abs(original[i] - after[i]) <= Math.Max(0.00001, Math.Abs(original[i])*1e-7),
                    "Solid centroid or volume changed.");
    }

    static void Appearance(ModelDoc2 model, string name) {
        string color;
        if (!colors.TryGetValue(name, out color)) return;
        int rgb = Convert.ToInt32(color.Substring(1),16);
        model.MaterialPropertyValues = new double[]{((rgb>>16)&255)/255.0, ((rgb>>8)&255)/255.0,
            (rgb&255)/255.0, 0.42,0.86,0.24,0.27,0,0};
    }

    static double[] Import(string step, string output) {
        Require(sw.GetDocumentCount() == 0, "Unexpected open documents.");
        string name = Path.GetFileNameWithoutExtension(step);
        Console.WriteLine("Import {0}", Path.GetFileName(step));
        string local = Path.Combine(work, "input_" + name + ".step");
        File.Copy(step, local);
        int err = 0;
        bool connected = sw.GetUserPreferenceToggle(691); // swMultiCAD_Enable3DInterconnect
        object importOptions = sw.GetImportFileData(local);
        var source = sw.LoadFile4(local, connected ? "" : "r", importOptions, ref err);
        Require(source != null && err == 0, "LoadFile4 failed, errors=" + err);
        createdTitles.Add(source.GetTitle());
        var imported = SingleBody(source);
        double[] before = Measure(imported);
        var copy = (Body2)imported.Copy();
        Require(copy != null && copy.IsTemporaryBody(), "Body copy failed.");
        ModelDoc2 native = New("gb_part.prtdot");
        var feature = (Feature)((PartDoc)native).CreateFeatureFromBody3(copy, false, 1);
        Require(feature != null, "CreateFeatureFromBody3 failed.");
        sw.CloseDoc(source.GetTitle());
        feature.Name = "Solid_" + name;
        Appearance(native, name);
        SameMeasurements(before, Measure(SingleBody(native)));
        Save(native, output);
        sw.CloseDoc(native.GetTitle());
        var reopened = Reopen(output, Part);
        var body = SingleBody(reopened);
        double[] after = Measure(body);
        SameMeasurements(before, after);
        Require(Items((object)reopened.Extension.GetDependencies(true, false, false, true, true)).Length == 0,
                "Native part has external dependencies.");
        var faults = body.Check3;
        Require(faults == null || faults.Count == 0, "Body check reported a fault.");
        sw.CloseDoc(reopened.GetTitle());
        return after;
    }

    static void Assemble(string[] files, string target) {
        ModelDoc2 model = New("gb_assembly.asmdot");
        var assembly = (AssemblyDoc)model;
        var transforms = new double[files.Length*16];
        for(int i=0;i<files.Length;++i) Array.Copy(Identity,0,transforms,i*16,16);
        var origins = Enumerable.Repeat("",files.Length).ToArray();
        var parts = Items((object)assembly.AddComponents3(files,transforms,origins));
        Require(parts.Length == files.Length, "Incomplete insertion.");
        foreach(Component2 part in parts) {
            Require(part != null, "Component missing.");
            if (!part.IsFixed()) {
                Require(part.Select4(false, null, false), "Cannot select component.");
                assembly.FixComponent();
            }
        }
        Save(model, target);
        sw.CloseDoc(model.GetTitle());
    }

    static List<object> InspectAssembly(string file, Dictionary<string,double[]> metrics) {
        ModelDoc2 model = Reopen(file, Assembly);
        var assembly = (AssemblyDoc)model;
        assembly.ResolveAllLightWeightComponents(false);
        var seen = new HashSet<string>(IgnoreCase);
        foreach (Component2 item in Items((object)assembly.GetComponents(false))) {
            Require(!item.IsSuppressed() && item.IsFixed(), "Suppressed or floating component.");
            string path = item.GetPathName();
            string name = Path.GetFileNameWithoutExtension(path);
            Require(metrics.ContainsKey(name) && seen.Add(name) && IgnoreCase.Equals(
                Path.Combine(destination,name+".SLDPRT"), path), "Unexpected component path.");
            var xf = (double[])item.Transform2.ArrayData;
            for (int i=0; i<13; ++i)
                Require(Math.Abs(xf[i]-Identity[i]) < 1e-10, "Transform differs from identity for " + name);
            var part = (ModelDoc2)item.GetModelDoc2();
            Require(part != null && IgnoreCase.Equals(part.GetPathName(),path),"Unresolved component.");
            SameMeasurements(metrics[name],Measure(SingleBody(part)));
        }
        Require(seen.Count == metrics.Count, "Missing assembly components.");
        var overlaps = new List<object>();
        var mgr = assembly.InterferenceDetectionManager;
        bool previousCoincidence = mgr.TreatCoincidenceAsInterference;
        bool previousHidden = mgr.IgnoreHiddenBodies;
        bool previousIgnored = mgr.ShowIgnoredInterferences;
        try {
            mgr.TreatCoincidenceAsInterference = false;
            mgr.IgnoreHiddenBodies = false;
            mgr.ShowIgnoredInterferences = true;
            var results = Items((object)mgr.GetInterferences());
            Require(mgr.GetInterferenceCount() == results.Length, "Interference count mismatch.");
            foreach (Interference overlap in results) {
                var names = Items((object)overlap.Components).Cast<Component2>()
                    .Select(p => Path.GetFileNameWithoutExtension(p.GetPathName())).ToArray();
                overlaps.Add(new { parts = names, volume_mm3 = overlap.Volume * 1e9,
                                   possible = overlap.IsPossibleInterference });
            }
        } finally {
            mgr.TreatCoincidenceAsInterference = previousCoincidence;
            mgr.IgnoreHiddenBodies = previousHidden;
            mgr.ShowIgnoredInterferences = previousIgnored;
            mgr.Done();
        }
        sw.CloseDoc(model.GetTitle());
        Require(sw.GetDocumentCount() == 0, "Unexpected open documents after assembly close.");
        return overlaps;
    }

    static int Run(string[] args) {
        string[] steps = Directory.GetFiles(args[0],"*.step");
        Array.Sort(steps,IgnoreCase);
        Require(steps.Length > 0, "Input directory contains no STEP files.");
        destination = args[1];
        templates = args[2];
        work = args[3];
        if (args.Length == 5)
            colors = new Dictionary<string,string>(
                Json.Deserialize<Dictionary<string,string>>(File.ReadAllText(args[4])), IgnoreCase);
        foreach (var kv in colors)
            Require(System.Text.RegularExpressions.Regex.IsMatch(kv.Value, "^#[0-9a-fA-F]{6}$"),
                "Invalid color for " + kv.Key);
        foreach (string template in new string[]{"gb_part.prtdot", "gb_assembly.asmdot"})
            Require(File.Exists(Path.Combine(templates,template)), "Missing " + template);
        Directory.CreateDirectory(destination);
        Require(!Directory.EnumerateFileSystemEntries(destination).Any(),"Output directory must be empty.");
        Require(Process.GetProcessesByName("SLDWORKS").Length == 0, "SOLIDWORKS already running.");
        DateTime start = DateTime.Now;
        var candidate = (ISldWorks)Activator.CreateInstance(Type.GetTypeFromProgID("SldWorks.Application.33",true));
        var process = Process.GetProcessById(candidate.GetProcessID());
        Require(process.StartTime >= start.AddSeconds(-1) && !candidate.UserControl &&
                candidate.GetDocumentCount() == 0, "Not a new isolated process. No changes made.");
        sw = candidate;
        Console.WriteLine("SOLIDWORKS {0}, process {1}", sw.RevisionNumber(),process.Id);
        var metrics = new Dictionary<string,double[]>(IgnoreCase);
        var files = new List<string>();
        var parts = new List<object>();
        foreach (string step in steps) {
            string stem = Path.GetFileNameWithoutExtension(step);
            string output = Path.Combine(destination,stem + ".SLDPRT");
            double[] value = Import(step, output);
            files.Add(output);
            metrics.Add(stem, value);
            parts.Add(new { name = stem, volume_mm3 = value[3],
                            centroid_mm = value.Take(3).ToArray(), body_faults = 0, external_refs = 0 });
        }
        string target = Path.Combine(destination, "Pocket.SLDASM");
        Assemble(files.ToArray(),target);
        var overlaps = InspectAssembly(target, metrics);
        var summary = new { solidworks = sw.RevisionNumber(), assembly = "Pocket.SLDASM",
            reopened = true, regeneration = regeneration, fixed_identity = true, parts = parts, interference_count = overlaps.Count,
            interferences = overlaps };
        File.WriteAllText(Path.Combine(destination, "verification.json"), Json.Serialize(summary));
        Console.WriteLine(Json.Serialize(summary));
        return overlaps.Count == 0 ? 0 : 2;
    }

    static void EndIsolatedSession() {
        if (sw == null) return;
        Console.WriteLine("Exit check: userControl={0}, visible={1}, documents={2}",
                          sw.UserControl,sw.Visible,sw.GetDocumentCount());
        if (sw.GetDocumentCount() != 0) {
            foreach (ModelDoc2 doc in Items((object)sw.GetDocuments())) {
                string path = doc.GetPathName();
                if (String.IsNullOrEmpty(path) ? !createdTitles.Contains(doc.GetTitle()) :
                    !IgnoreCase.Equals(Path.GetDirectoryName(path), destination) &&
                    !IgnoreCase.Equals(Path.GetDirectoryName(path), work)) {
                    Console.Error.WriteLine("Unrecognized open document, leaving session open.");
                    return;
                }
            }
            sw.CloseAllDocuments(true);
        }
        if (sw.GetDocumentCount() == 0) {
            // Import may set UserControl=true even in an invisible COM instance.
            if (!sw.Visible && sw.UserControl) sw.UserControl = false;
            sw.ExitApp();
        }
    }

    [STAThread]
    static int Main(string[] args) {
        CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
        try { return Run(args); }
        catch (Exception ex) { Console.Error.WriteLine(ex); return 1; }
        finally {
            EndIsolatedSession();
        }
    }
}
