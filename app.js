const $ = selector => document.querySelector(selector);

const STORAGE_KEY = "diario-v1";
const MEAL_TYPES = ["Breakfast", "Lunch", "Dinner", "Snack"];
const ACTIVITY_LEVELS = {
    sedentary: 1.2,
    light: 1.375,
    moderate: 1.55,
    high: 1.725,
    very: 1.9
};
const PLANNING_GOALS = {
    gain: { adjustment: 250, macros: [30, 25, 45] },
    maintain: { adjustment: 0, macros: [25, 30, 45] },
    lose: { adjustment: -500, macros: [30, 30, 40] }
};

let state = {
    meals: [],
    foods: [],
    water: {},
    habits: [],
    goals: { kcal: 2000, p: 120, c: 230, f: 65 },
    bmi: { weight: "", height: "" },
    planning: {
        weight: "",
        height: "",
        age: "",
        sex: "",
        activity: "",
        goal: "",
        result: null
    }
};

let selectedDate = toISODate(new Date());
let editingMealId = null;

function loadState() {
    try {
        const savedState = localStorage.getItem(STORAGE_KEY);
        if (savedState) {
            state = Object.assign(state, JSON.parse(savedState));
        }

        state.bmi = Object.assign({ weight: "", height: "" }, state.bmi || {});
        state.planning = Object.assign({
            weight: "",
            height: "",
            age: "",
            sex: "",
            activity: "",
            goal: "",
            result: null
        }, state.planning || {});
        state.water = Object.assign({}, state.water || {});
        state.habits = Array.isArray(state.habits) ? state.habits : [];
    } catch (error) {
        console.error("Could not load saved food diary data.", error);
    }
}

function saveState() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
        console.error("Could not save food diary data.", error);
    }
}

function toISODate(date) {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 10);
}

function roundToInteger(value) {
    return Math.round(value);
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"]/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;"
    })[character]);
}

function calculateCaloriesPer100g(food) {
    if (food.k100 > 0) {
        return food.k100;
    }

    return food.p100 * 4 + food.c100 * 4 + food.f100 * 9;
}

function calculateMealNutrition(meal) {
    const servingMultiplier = meal.g / 100;

    return {
        p: meal.p100 * servingMultiplier,
        c: meal.c100 * servingMultiplier,
        f: meal.f100 * servingMultiplier,
        k: calculateCaloriesPer100g(meal) * servingMultiplier
    };
}

function calculateDailyTotals(date) {
    const mealsForDate = state.meals.filter(meal => meal.fecha === date);

    return mealsForDate.reduce((totals, meal) => {
        const nutrition = calculateMealNutrition(meal);
        totals.p += nutrition.p;
        totals.c += nutrition.c;
        totals.f += nutrition.f;
        totals.k += nutrition.k;
        return totals;
    }, { p: 0, c: 0, f: 0, k: 0 });
}

function createProgressBar(label, value, goal, color, unit) {
    const percentage = goal ? Math.min(100, value / goal * 100) : 0;

    return `<div class="row"><span>${label}</span><span>${roundToInteger(value)} / ${goal} ${unit}</span></div>` +
        `<div class="bar"><i style="width:${percentage}%;background:${color}"></i></div>`;
}

function renderDailySummary() {
    const totals = calculateDailyTotals(selectedDate);
    const goals = state.goals;
    const calorieSummary = `<div class="row" style="align-items:baseline;margin-bottom:12px">` +
        `<span class="big">${roundToInteger(totals.k)}</span>` +
        `<span class="mu">kcal of ${goals.kcal}</span></div>`;
    const nutritionBars =
        createProgressBar("Calories", totals.k, goals.kcal, "var(--ok)", "kcal") +
        createProgressBar("Protein", totals.p, goals.p, "var(--p)", "g") +
        createProgressBar("Carbs", totals.c, goals.c, "var(--c)", "g") +
        createProgressBar("Fat", totals.f, goals.f, "var(--f)", "g");

    $("#resumen").innerHTML = calorieSummary + nutritionBars;
}

function renderMealForm() {
    const mealBeingEdited = state.meals.find(meal => meal.id === editingMealId);
    const meal = mealBeingEdited || {
        tipo: "Breakfast",
        nombre: "",
        g: 100,
        p100: 0,
        c100: 0,
        f100: 0
    };

    $("#ft").textContent = editingMealId ? "Edit meal" : "Add meal";
    $("#form").innerHTML = `
        <div class="g">
            <div>
                <label for="tipo">Type</label>
                <select id="tipo">${MEAL_TYPES.map(type =>
        `<option${type === meal.tipo ? " selected" : ""}>${type}</option>`
    ).join("")}</select>
            </div>
            <div>
                <label for="g">Amount (g)</label>
                <input id="g" type="number" min="1" step="any" value="${meal.g}">
            </div>
            <div style="grid-column:1/-1">
                <label for="nombre">Food</label>
                <input id="nombre" list="dl" autocomplete="off" placeholder="e.g. cooked rice" value="${escapeHtml(meal.nombre)}">
            </div>
        </div>
        <p class="tag">Values per 100 g</p>
        <div class="g g4">
            <div>
                <label for="p100">Protein (g)</label>
                <input id="p100" type="number" min="0" step="any" value="${meal.p100}">
            </div>
            <div>
                <label for="c100">Carbs (g)</label>
                <input id="c100" type="number" min="0" step="any" value="${meal.c100}">
            </div>
            <div>
                <label for="f100">Fat (g)</label>
                <input id="f100" type="number" min="0" step="any" value="${meal.f100}">
            </div>
            <div>
                <label for="k100">Calories (kcal)</label>
                <input id="k100" type="number" min="0" step="any" value="${meal.k100 || ""}">
            </div>
        </div>
        <p style="margin:14px 0 0">
            <button class="btn" id="add">${editingMealId ? "Save changes" : "Add meal"}</button>
            ${editingMealId ? '<button class="btn s" id="cx">Cancel</button>' : ""}
        </p>`;

    const updateAutomaticCalories = () => {
        const protein = Number($("#p100").value);
        const carbohydrates = Number($("#c100").value);
        const fat = Number($("#f100").value);
        $("#k100").placeholder = "auto: " + roundToInteger(protein * 4 + carbohydrates * 4 + fat * 9);
    };

    ["p100", "c100", "f100"].forEach(inputId => {
        $("#" + inputId).oninput = updateAutomaticCalories;
    });
    updateAutomaticCalories();

    $("#nombre").oninput = event => {
        const foodName = event.target.value.trim().toLowerCase();
        const savedFood = state.foods.find(food => food.nombre.toLowerCase() === foodName);

        if (!savedFood) {
            return;
        }

        $("#p100").value = savedFood.p100;
        $("#c100").value = savedFood.c100;
        $("#f100").value = savedFood.f100;
        $("#k100").value = savedFood.k100 || "";
        updateAutomaticCalories();
    };

    $("#add").onclick = saveMealFromForm;
    if ($("#cx")) {
        $("#cx").onclick = () => {
            editingMealId = null;
            renderApp();
        };
    }
}

function saveMealFromForm() {
    const nameInput = $("#nombre");
    const name = nameInput.value.trim();
    const amount = Number($("#g").value);

    if (!name || !(amount > 0)) {
        nameInput.focus();
        return;
    }

    const mealData = {
        tipo: $("#tipo").value,
        nombre: name,
        g: amount,
        p100: Number($("#p100").value) || 0,
        c100: Number($("#c100").value) || 0,
        f100: Number($("#f100").value) || 0,
        k100: Number($("#k100").value) || 0
    };
    const savedFood = {
        nombre: name,
        p100: mealData.p100,
        c100: mealData.c100,
        f100: mealData.f100,
        k100: mealData.k100
    };
    const savedFoodIndex = state.foods.findIndex(
        food => food.nombre.toLowerCase() === name.toLowerCase()
    );

    if (savedFoodIndex >= 0) {
        state.foods[savedFoodIndex] = savedFood;
    } else {
        state.foods.push(savedFood);
    }

    if (editingMealId) {
        const existingMeal = state.meals.find(meal => meal.id === editingMealId);
        Object.assign(existingMeal, mealData);
        editingMealId = null;
    } else {
        state.meals.push({
            id: Date.now(),
            fecha: selectedDate,
            ...mealData
        });
    }

    saveState();
    renderApp();
}

function renderMealList() {
    const mealsForDate = state.meals.filter(meal => meal.fecha === selectedDate);

    if (!mealsForDate.length) {
        $("#lista").innerHTML =
            '<p class="empty">No meals logged for this day yet. Add the first one above.</p>';
        return;
    }

    const mealTypesWithEntries = MEAL_TYPES.filter(type =>
        mealsForDate.some(meal => meal.tipo === type)
    );
    $("#lista").innerHTML = mealTypesWithEntries.map(type => {
        const mealsOfType = mealsForDate.filter(meal => meal.tipo === type);
        const mealRows = mealsOfType.map(meal => {
            const nutrition = calculateMealNutrition(meal);

            return `
                <div class="meal">
                    <div>
                        <b>${escapeHtml(meal.nombre)}</b> <small>${meal.g} g</small><br>
                        <small>${roundToInteger(nutrition.k)} kcal · P ${nutrition.p.toFixed(1)} · C ${nutrition.c.toFixed(1)} · F ${nutrition.f.toFixed(1)}</small>
                    </div>
                    <div>
                        <button class="ib" data-e="${meal.id}" aria-label="Edit">Edit</button>
                        <button class="ib" data-d="${meal.id}" aria-label="Delete">Delete</button>
                    </div>
                </div>`;
        }).join("");

        return `<p class="tag"><b>${type}</b></p>${mealRows}`;
    }).join("");

    $("#lista").querySelectorAll("[data-e]").forEach(button => {
        button.onclick = () => {
            editingMealId = Number(button.dataset.e);
            renderMealForm();
            $("#form").scrollIntoView({ behavior: "smooth" });
        };
    });

    $("#lista").querySelectorAll("[data-d]").forEach(button => {
        button.onclick = () => {
            if (!confirm("Delete this meal?")) {
                return;
            }

            const mealId = Number(button.dataset.d);
            state.meals = state.meals.filter(meal => meal.id !== mealId);
            saveState();
            renderApp();
        };
    });
}

function renderWaterTracker() {
    const total = Number(state.water[selectedDate]) || 0;
    $("#waterTotal").textContent = `Water consumed: ${total} ml`;
}

function addWater(event) {
    event.preventDefault();

    const amount = Number($("#waterAmount").value);
    if (!(amount > 0) || !Number.isInteger(amount)) {
        return;
    }

    state.water[selectedDate] = (Number(state.water[selectedDate]) || 0) + amount;
    saveState();
    $("#waterAmount").value = "";
    renderWaterTracker();
}

function renderHabits() {
    if (!state.habits.length) {
        $("#habitList").innerHTML = '<p class="empty">No personal habits added yet.</p>';
        return;
    }

    $("#habitList").innerHTML = state.habits.map(habit => `
        <div class="habit-row">
            <label class="habit-label">
                <input type="checkbox" data-habit-toggle="${habit.id}"
                    ${habit.completedDates.includes(selectedDate) ? "checked" : ""}>
                <span>${escapeHtml(habit.name)}</span>
            </label>
            <button class="ib" data-habit-delete="${habit.id}"
                aria-label="Delete ${escapeHtml(habit.name)}">Delete</button>
        </div>`
    ).join("");

    $("#habitList").querySelectorAll("[data-habit-toggle]").forEach(input => {
        input.onchange = () => {
            const habit = state.habits.find(item => item.id === Number(input.dataset.habitToggle));
            if (!habit) {
                return;
            }

            if (input.checked) {
                if (!habit.completedDates.includes(selectedDate)) {
                    habit.completedDates.push(selectedDate);
                }
            } else {
                habit.completedDates = habit.completedDates.filter(date => date !== selectedDate);
            }

            saveState();
            renderHabits();
        };
    });

    $("#habitList").querySelectorAll("[data-habit-delete]").forEach(button => {
        button.onclick = () => {
            if (!confirm("Delete this habit?")) {
                return;
            }

            const habitId = Number(button.dataset.habitDelete);
            state.habits = state.habits.filter(habit => habit.id !== habitId);
            saveState();
            renderHabits();
        };
    });
}

function addHabit(event) {
    event.preventDefault();

    const nameInput = $("#habitName");
    const name = nameInput.value.trim();
    if (!name) {
        nameInput.focus();
        return;
    }

    state.habits.push({
        id: Date.now(),
        name,
        completedDates: []
    });
    saveState();
    nameInput.value = "";
    renderHabits();
}

function renderWeeklyCharts() {
    const referenceDate = new Date(selectedDate + "T12:00:00");
    const week = [];

    for (let daysAgo = 6; daysAgo >= 0; daysAgo--) {
        const day = new Date(referenceDate);
        day.setDate(day.getDate() - daysAgo);
        week.push({
            date: day,
            totals: calculateDailyTotals(toISODate(day))
        });
    }

    renderWeeklyCaloriesChart(week);
    renderWeeklyMacroSummary(week);
}

function renderWeeklyCaloriesChart(week) {
    const calorieGoal = state.goals.kcal;
    const highestCalories = Math.max(calorieGoal, ...week.map(day => day.totals.k), 1);
    const chartWidth = 560;
    const chartHeight = 220;
    const barWidth = 48;
    const barGap = (chartWidth - barWidth * 7) / 8;
    const weekdayInitials = ["S", "M", "T", "W", "T", "F", "S"];
    const goalY = chartHeight - calorieGoal / highestCalories * chartHeight;

    let chart = `<svg viewBox="0 0 ${chartWidth} ${chartHeight + 28}" role="img" aria-label="Calories for the last 7 days">`;
    chart += `<line x1="0" x2="${chartWidth}" y1="${goalY}" y2="${goalY}" stroke="var(--mu)" stroke-dasharray="4 4"/>`;
    chart += `<text x="${chartWidth}" y="${goalY - 4}" text-anchor="end" font-size="11" fill="var(--mu)">goal ${calorieGoal}</text>`;

    week.forEach((day, index) => {
        const calories = day.totals.k;
        const barHeight = calories / highestCalories * chartHeight;
        const x = barGap + index * (barWidth + barGap);
        const barColor = calories > calorieGoal * 1.1 ? "var(--f)" : "var(--ok)";

        chart += `<rect x="${x}" y="${chartHeight - barHeight}" width="${barWidth}" height="${barHeight}" rx="5" fill="${barColor}"/>`;
        if (calories) {
            chart += `<text x="${x + barWidth / 2}" y="${chartHeight - barHeight - 5}" text-anchor="middle" font-size="12" fill="var(--tx)">${roundToInteger(calories)}</text>`;
        }
        chart += `<text x="${x + barWidth / 2}" y="${chartHeight + 18}" text-anchor="middle" font-size="12" fill="var(--mu)">${weekdayInitials[day.date.getDay()]} ${day.date.getDate()}</text>`;
    });

    $("#chCal").innerHTML = chart + "</svg>";
}

function renderWeeklyMacroSummary(week) {
    const daysWithMeals = week.filter(day => day.totals.k > 0);
    const numberOfDays = daysWithMeals.length || 1;
    const averageFor = nutrient => daysWithMeals.reduce(
        (total, day) => total + day.totals[nutrient],
        0
    ) / numberOfDays;

    $("#prom").textContent = daysWithMeals.length
        ? `Average over ${daysWithMeals.length} day(s) with entries: ${roundToInteger(averageFor("k"))} kcal per day.`
        : "No entries in these 7 days.";

    const proteinCalories = averageFor("p") * 4;
    const carbohydrateCalories = averageFor("c") * 4;
    const fatCalories = averageFor("f") * 9;
    const totalMacroCalories = proteinCalories + carbohydrateCalories + fatCalories;

    if (!totalMacroCalories) {
        $("#chMac").innerHTML = '<p class="empty">No data yet.</p>';
        return;
    }

    const macros = [
        ["Protein", proteinCalories, "var(--p)", averageFor("p")],
        ["Carbs", carbohydrateCalories, "var(--c)", averageFor("c")],
        ["Fat", fatCalories, "var(--f)", averageFor("f")]
    ];
    const chart = `<div style="display:flex;height:22px;border-radius:99px;overflow:hidden;margin-bottom:12px">` +
        macros.map(([, calories, color]) =>
            `<i style="width:${calories / totalMacroCalories * 100}%;background:${color}"></i>`
        ).join("") +
        "</div>";
    const details = macros.map(([name, calories, color, grams]) =>
        `<div class="row" style="margin-bottom:4px">` +
        `<span><b style="color:${color}">■</b> ${name}</span>` +
        `<span>${roundToInteger(calories / totalMacroCalories * 100)}% · ${roundToInteger(grams)} g/day</span></div>`
    ).join("");

    $("#chMac").innerHTML = chart + details;
}

function renderSettings() {
    const goalFields = [
        ["kcal", "Calories (kcal)"],
        ["p", "Protein (g)"],
        ["c", "Carbs (g)"],
        ["f", "Fat (g)"]
    ];

    $("#metas").innerHTML = goalFields.map(([key, label]) =>
        `<div><label for="m_${key}">${label}</label><input id="m_${key}" type="number" min="0" value="${state.goals[key]}"></div>`
    ).join("");

    $("#gm").onclick = () => {
        goalFields.forEach(([key]) => {
            state.goals[key] = Number($("#m_" + key).value) || 0;
        });
        saveState();
        renderApp();
        $("#ok").textContent = "Saved.";
        setTimeout(() => $("#ok").textContent = "", 2000);
    };

    $("#peso").value = state.bmi.weight;
    $("#altura").value = state.bmi.height;
    const updateBmiInputs = () => {
        state.bmi.weight = $("#peso").value;
        state.bmi.height = $("#altura").value;
        saveState();
        renderBmi();
    };
    $("#peso").oninput = updateBmiInputs;
    $("#altura").oninput = updateBmiInputs;
    renderBmi();

    renderSavedFoods();
}

function renderSavedFoods() {
    if (!state.foods.length) {
        $("#foods").innerHTML =
            '<p class="empty">Foods you add are saved here so you can reuse them.</p>';
        return;
    }

    $("#foods").innerHTML = state.foods.map((food, index) => `
        <div class="meal">
            <div>
                <b>${escapeHtml(food.nombre)}</b><br>
                <small>per 100 g: ${food.k100 ? food.k100 + " kcal · " : ""}P ${food.p100} · C ${food.c100} · F ${food.f100}</small>
            </div>
            <button class="ib" data-x="${index}">Delete</button>
        </div>`
    ).join("");

    $("#foods").querySelectorAll("[data-x]").forEach(button => {
        button.onclick = () => {
            state.foods.splice(Number(button.dataset.x), 1);
            saveState();
            renderApp();
        };
    });
}

function renderBmi() {
    const weight = Number(state.bmi.weight);
    const heightInMeters = Number(state.bmi.height) / 100;
    const figure = $("#imcSilueta");
    const result = $("#imcResultado");

    figure.setAttribute("class", "imc-figure");
    result.textContent = "";

    if (!(weight > 0 && heightInMeters > 0) ||
        !Number.isFinite(weight) || !Number.isFinite(heightInMeters)) {
        return;
    }

    const bmi = weight / (heightInMeters * heightInMeters);
    let category;

    if (bmi < 18.5) {
        category = ["imc-low", "Underweight"];
    } else if (bmi < 25) {
        category = ["imc-healthy", "Healthy range"];
    } else {
        category = ["imc-high", "High BMI"];
    }

    figure.classList.add(category[0]);
    result.textContent = `BMI: ${bmi.toFixed(1)} · ${category[1]}`;
}

function calculatePlan(planning) {
    const weight = Number(planning.weight);
    const height = Number(planning.height);
    const age = Number(planning.age);
    const activityMultiplier = ACTIVITY_LEVELS[planning.activity];
    const goal = PLANNING_GOALS[planning.goal];

    if (!(weight > 0 && height > 0 && age >= 18 && age <= 120) ||
        !Number.isFinite(weight) || !Number.isFinite(height) || !Number.isFinite(age) ||
        (planning.sex !== "male" && planning.sex !== "female") ||
        !activityMultiplier || !goal) {
        return null;
    }

    const sexAdjustment = planning.sex === "male" ? 5 : -161;
    const basalMetabolicRate = 10 * weight + 6.25 * height - 5 * age + sexAdjustment;
    const calories = Math.round(basalMetabolicRate * activityMultiplier + goal.adjustment);

    if (!(calories > 0) || !Number.isFinite(calories)) {
        return null;
    }

    const [proteinPercent, fatPercent, carbsPercent] = goal.macros;

    return {
        kcal: calories,
        p: Math.round(calories * proteinPercent / 100 / 4),
        f: Math.round(calories * fatPercent / 100 / 9),
        c: Math.round(calories * carbsPercent / 100 / 4),
        proteinPercent,
        fatPercent,
        carbsPercent
    };
}

function renderPlanningResult() {
    const result = state.planning.result;
    $("#planningResults").classList.toggle("hide", !result);
    $("#applyPlan").disabled = !result;

    if (!result) {
        return;
    }

    $("#planSummary").innerHTML =
        `<div class="row"><b>Calories</b><span>${result.kcal} kcal</span></div>` +
        `<div class="row"><span>Protein (${result.proteinPercent}%)</span><span>${result.p} g</span></div>` +
        `<div class="row"><span>Fat (${result.fatPercent}%)</span><span>${result.f} g</span></div>` +
        `<div class="row"><span>Carbohydrates (${result.carbsPercent}%)</span><span>${result.c} g</span></div>`;
}

function renderPlanning() {
    if (state.planning.result) {
        state.planning.result = calculatePlan(state.planning);
    }

    const planningFields = [
        ["planWeight", "weight"],
        ["planHeight", "height"],
        ["planAge", "age"],
        ["planSex", "sex"],
        ["planActivity", "activity"],
        ["planGoal", "goal"]
    ];

    planningFields.forEach(([elementId, property]) => {
        const input = $("#" + elementId);
        input.value = state.planning[property];
        input.oninput = () => {
            state.planning[property] = input.value;
            state.planning.result = null;
            $("#planError").textContent = "";
            $("#planApplyStatus").textContent = "";
            saveState();
            renderPlanningResult();
        };
    });

    $("#planningForm").onsubmit = event => {
        event.preventDefault();
        state.planning.result = calculatePlan(state.planning);

        if (!state.planning.result) {
            $("#planError").textContent = "Enter valid adult details to calculate a plan.";
            renderPlanningResult();
            return;
        }

        $("#planError").textContent = "";
        $("#planApplyStatus").textContent = "";
        saveState();
        renderPlanningResult();
    };

    $("#applyPlan").onclick = () => {
        if (!state.planning.result) {
            return;
        }

        state.goals = {
            kcal: state.planning.result.kcal,
            p: state.planning.result.p,
            c: state.planning.result.c,
            f: state.planning.result.f
        };
        saveState();
        renderApp();
        $("#planApplyStatus").textContent = "Applied to Daily goals.";
    };

    renderPlanningResult();
}

function renderApp() {
    $("#fecha").value = selectedDate;
    $("#dl").innerHTML = state.foods.map(food =>
        `<option value="${escapeHtml(food.nombre)}">`
    ).join("");

    renderDailySummary();
    renderMealForm();
    renderMealList();
    renderWaterTracker();
    renderHabits();
    renderWeeklyCharts();
    renderSettings();
    renderPlanning();
}

function changeSelectedDate(daysToShift) {
    const date = new Date(selectedDate + "T12:00:00");
    date.setDate(date.getDate() + daysToShift);
    selectedDate = toISODate(date);
    editingMealId = null;
    renderApp();
}

$("#prev").onclick = () => changeSelectedDate(-1);
$("#next").onclick = () => changeSelectedDate(1);
$("#fecha").onchange = event => {
    if (!event.target.value) {
        return;
    }

    selectedDate = event.target.value;
    editingMealId = null;
    renderApp();
};

$("#waterForm").onsubmit = addWater;
$("#waterGlass").onclick = () => {
    $("#waterAmount").value = "250";
    $("#waterForm").requestSubmit();
};
$("#habitForm").onsubmit = addHabit;

document.querySelectorAll("nav button").forEach(button => {
    button.onclick = () => {
        document.querySelectorAll("nav button").forEach(tab => {
            tab.setAttribute("aria-selected", tab === button);
        });

        ["hoy", "sem", "aj", "plan"].forEach(sectionId => {
            $("#" + sectionId).classList.toggle("hide", sectionId !== button.dataset.t);
        });
    };
});

loadState();
renderApp();
