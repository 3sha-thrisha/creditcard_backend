/**
 * Mock fraud detection heuristics
 * Returns { is_fraud: Boolean, risk_score: Float }
 */
function analyzeTransaction(transaction) {
    const { amount, merchant, location } = transaction;
    let risk_score = 0;

    // High amount heuristic
    if (Number(amount) > 5000) risk_score += 0.6;
    else if (Number(amount) > 1000) risk_score += 0.3;

    // Suspicious merchant heuristic
    const suspiciousMerchants = ['DarkWeb Inc', 'Unknown Sender', 'CryptoExchange XYZ'];
    if (suspiciousMerchants.includes(merchant)) risk_score += 0.5;

    // Location heuristic (e.g. random risky locations)
    const riskyLocations = ['CountryX', 'NoMansLand', 'Offshore Island'];
    if (riskyLocations.includes(location)) risk_score += 0.4;

    // Normalize risk score between 0 and 1
    risk_score = Math.min(Math.max(risk_score, 0), 1);

    return {
        is_fraud: risk_score >= 0.75,
        risk_score: risk_score
    };
}

module.exports = { analyzeTransaction };
