'use strict';
// Loaded once, on the very first start, so there is something to try out.
const q = (id, subject, text, options, correct, solution, time) => ({ id, subject, text, image: '', options, correct, solution, solutionImage: '', time, marks: 2, neg: 0.66 });
module.exports = {
  id: 'sample-set', title: 'Sample test (try it, then delete it)', updatedAt: Date.now(),
  questions: [
    q('sample-1', 'Polity', 'Consider the following statements:\n1. The Constitution of India came into force on 26 January 1950.\n2. The Constituent Assembly adopted the Constitution on 26 November 1949.\nWhich of the statements given above is/are correct?', ['1 only', '2 only', 'Both 1 and 2', 'Neither 1 nor 2'], 2, 'The Constitution was adopted on 26 November 1949 and came into force on 26 January 1950. Both statements are correct.', 60),
    q('sample-2', 'Geography', 'The Tropic of Cancer passes through which of the following States?\n1. Gujarat\n2. Odisha\n3. Mizoram\nSelect the correct answer using the code given below.', ['1 and 2 only', '1 and 3 only', '2 and 3 only', '1, 2 and 3'], 1, 'The Tropic of Cancer passes through Gujarat, Rajasthan, Madhya Pradesh, Chhattisgarh, Jharkhand, West Bengal, Tripura and Mizoram. It does not pass through Odisha.', 60),
    q('sample-3', 'History', 'Who gave the call for "Purna Swaraj" as Congress President at the Lahore Session of 1929?', ['Mahatma Gandhi', 'Jawaharlal Nehru', 'Subhas Chandra Bose', 'Motilal Nehru'], 1, 'Jawaharlal Nehru presided over the Lahore Session in December 1929, where the Purna Swaraj resolution was passed.', 30),
    q('sample-4', 'CSAT', 'If $x + \\frac{1}{x} = 3$, what is the value of $x^2 + \\frac{1}{x^2}$?', ['$5$', '$7$', '$9$', '$11$'], 1, 'Square both sides:\n$$x^2 + 2 + \\frac{1}{x^2} = 9$$\nSo $x^2 + \\frac{1}{x^2} = 9 - 2 = 7$.', 60),
    q('sample-5', 'Science and Technology', 'विभवांतर (potential difference) का SI मात्रक क्या है?', ['Ampere', 'Volt', 'Ohm', 'Watt'], 1, 'Potential difference is work done per unit charge: 1 volt = 1 joule per coulomb.', 30),
  ],
};
