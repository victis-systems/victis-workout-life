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
      [0, "lift", "45", "Good"], [1, "walk", "30", "Good"], [2, "run", "25", "Tough"], [3, "lift", "50", "Good"],
      [4, "rest", null, null], [5, "body", "20", "Okay"], [6, "lift", "40", "Good"], [7, "sport", "60", "Good"],
      [8, "walk", "35", "Okay"], [9, "lift", "45", "Tough"], [10, "labor", "90", "Okay"], [11, "run", "30", "Good"]
    ];
    return {
      local: { vs_welcome_seen: "1" },
      storage: {
        ft_profile: { gender: "male", heightIn: "70", startWeight: "196", metric: false, goalWeight: "180", goalBF: "", birthdate: "1988-09-03", manualAge: "" },
        ft_workouts: plan.map(function (p, i) { return { id: 2000 + i, date: day(p[0]), type: p[1], duration: p[2], feel: p[3] }; })
      }
    };
  },
  shots: [
    { name: "today", steps: [{ top: true }] },
    { name: "history", steps: [{ scroll: 900 }] },
    { name: "history-more", steps: [{ scroll: 900 }] }
  ]
};
