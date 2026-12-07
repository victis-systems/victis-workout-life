// Play Store screenshots for Workout Life: the made-up sample data loaded
// into the app and the screens to capture. Used by
// .github/workflows/store-screenshots.yml; nothing here ships in the app.
module.exports = {
  seed: function () {
    var pad = function (n) { return String(n).padStart(2, "0"); };
    var day = function (offset) {
      var d = new Date(); d.setDate(d.getDate() - offset);
      return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    };
    var plan = [
      [1, "lift", "45", "Good"], [2, "walk", "30", "Good"], [3, "run", "25", "Tough"], [4, "lift", "50", "Good"],
      [5, "rest", null, null], [6, "body", "20", "Okay"], [7, "lift", "40", "Good"], [8, "sport", "60", "Good"],
      [9, "walk", "35", "Okay"], [10, "lift", "45", "Tough"], [11, "labor", "90", "Okay"], [12, "run", "30", "Good"]
    ];
    return {
      local: {
        vs_welcome_seen: "1",
        vs_workout_notes_general: JSON.stringify([
          { text: "Knees felt good on the hill walk. Keep the pace.", date: day(2), time: "07:10" },
          { text: "Shoulder tight on overhead press, go lighter next time.", date: day(4), time: "18:32" }
        ])
      },
      storage: {
        ft_profile: { gender: "male", heightIn: "70", startWeight: "196", metric: false, goalWeight: "180", goalBF: "", birthdate: "1988-09-03", manualAge: "" },
        ft_workouts: plan.map(function (p, i) { return { id: 2000 + i, date: day(p[0]), type: p[1], duration: p[2], feel: p[3] }; })
      }
    };
  },
  shots: [
    { name: "log", steps: [{ top: true }, { click: "Walk" }, { type: "Minutes (optional)", text: "30" }, { click: "Good" }, { scrollTo: "Log today" }, { scroll: -110 }] },
    { name: "logged", steps: [{ click: "Log Walk", wait: 2500 }, { scrollTo: "day streak" }, { scroll: -120 }] },
    { name: "timer", steps: [{ scrollTo: "Start Circuit" }, { click: "Start Circuit", wait: 4500 }, { scrollTo: "Circuit Timer" }, { scroll: -120 }] },
    { name: "notes", steps: [{ click: "Stop", wait: 1200 }, { scrollTo: "Session Notes" }, { scroll: -40 }] },
    { name: "history", steps: [{ click: "Show recent history", wait: 1500 }, { scrollTo: "Hide recent history" }, { scroll: -60 }] },
    { name: "privacy", steps: [{ top: true }, { click: "\u2699", wait: 1800 }, { click: "Privacy", nth: "last", wait: 1500 }] }
  ]
};
