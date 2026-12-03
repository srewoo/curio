import type { PageExtract } from '@/types/session';

const page = (index: number, markdown: string): PageExtract => ({
  index,
  sourceName: 'fractions.pdf',
  markdown,
  status: 'ok',
});

// Original, kid-level chapter written for the eval. No third-party text.
export const FRACTIONS_PAGES: readonly PageExtract[] = [
  page(1, `# Fractions

A fraction describes a part of a whole thing. Imagine a pizza cut into 8 equal slices. If you eat 3 slices, you have eaten three eighths of the pizza. We write this as 3/8. A fraction has two numbers separated by a line, and each number has its own job.

The bottom number is called the denominator. It tells us how many equal parts the whole has been divided into. In 3/8, the denominator is 8 because the pizza has 8 equal slices. The top number is called the numerator. It tells us how many of those parts we are talking about. In 3/8, the numerator is 3 because we ate 3 slices.

The parts must always be equal. If a chocolate bar is broken into one big chunk and one tiny chunk, the pieces are not halves. A half means one of two equal parts, a quarter means one of four equal parts, and a third means one of three equal parts. You can find fractions of groups too. If 12 marbles are shared equally and you get 1/4 of them, you receive 3 marbles. Fractions are found in cooking, music, time and sharing.`),
  page(2, `## Equivalent Fractions

Different fractions can name exactly the same amount. These are called equivalent fractions. Picture a ribbon cut in half. One half, 1/2, is the same length as two quarters, 2/4, and the same as four eighths, 4/8. The pieces look different but the amount is equal.

To make an equivalent fraction, multiply the numerator and denominator by the same number. Starting with 1/2, multiply the top and bottom by 3 to get 3/6. We did not change the value because multiplying both numbers by the same number is like multiplying by 1. You can also divide the top and bottom by the same number. Starting with 6/8, divide both by 2 to get 3/4.

Dividing like this is called simplifying a fraction, or reducing it. A fraction is in its simplest form when the only number that divides both the numerator and the denominator is 1. To simplify fully, find the greatest common factor, which is the biggest number that divides both. For 12/18, the greatest common factor is 6, so the simplest form is 2/3. Always check your answer by drawing a picture of the fraction if you are unsure.`),
  page(3, `## Comparing Fractions

How do we know which fraction is bigger? When the denominators are the same, it is easy. The pieces are the same size, so the fraction with the larger numerator is greater. For example, 5/9 is greater than 2/9 because five pieces are more than two pieces.

When the numerators are the same, look at the denominators. A bigger denominator means the whole has been cut into more pieces, so each piece is smaller. That means 1/8 is less than 1/4. This surprises many students, because 8 is bigger than 4, but one slice from an eight-slice pizza is smaller than one slice from a four-slice pizza.

When both numbers are different, first change the fractions so they share a denominator. To compare 2/3 and 3/5, find a number both 3 and 5 divide into. The smallest is 15. Then 2/3 becomes 10/15 and 3/5 becomes 9/15. Since 10 is more than 9, we know 2/3 is greater than 3/5. We use the symbols greater than (>), less than (<) and equal to (=) to write comparisons. A number line is another helpful tool, because fractions further to the right are bigger.`),
  page(4, `## Adding Fractions with the Same Denominator

Adding fractions is easy when they already have the same denominator. Imagine you have 2/7 of a sandwich in one hand and 3/7 of a sandwich in the other. All the pieces are sevenths, so you simply count them: two sevenths plus three sevenths makes five sevenths. We write 2/7 + 3/7 = 5/7.

The rule is: add the numerators and keep the denominator the same. Do not add the denominators! A very common mistake is writing 2/7 + 3/7 = 5/14. That cannot be right, because the pieces are still sevenths. Adding does not change the size of the pieces, only how many we have.

Subtraction works the same way. To take 2/9 away from 7/9, subtract the numerators and keep the denominator. You get 5/9. Sometimes the answer can be simplified. For example, 1/6 + 3/6 = 4/6, and dividing top and bottom by 2 gives 2/3. If the sum is equal to the denominator, like 4/4 or 6/6, then the answer is one whole. So 3/8 + 5/8 = 8/8, which equals exactly 1. Practice with a fraction strip or a drawing to see these answers.`),
  page(5, `## Adding Fractions with Different Denominators

What if the denominators are different, as in 1/2 + 1/3? We cannot add them yet because halves and thirds are different sizes. First we need a common denominator, a number that both denominators divide into evenly. The best choice is the least common multiple of the denominators. For 2 and 3, the least common multiple is 6.

Now rewrite each fraction as an equivalent fraction with 6 on the bottom. Multiply 1/2 by 3/3 to get 3/6. Multiply 1/3 by 2/2 to get 2/6. At last, both are sixths, so we add the numerators: 3/6 + 2/6 = 5/6. So 1/2 + 1/3 = 5/6.

Here is a second example: 3/4 + 1/6. The denominators are 4 and 6, and the least common multiple is 12. Then 3/4 becomes 9/12 and 1/6 becomes 2/12. The sum is 11/12. A quick shortcut is to multiply the two denominators together to get a common denominator, such as 4 x 6 = 24, but this often gives bigger numbers that need simplifying later. Always check whether your final answer can be reduced. Subtracting fractions with different denominators follows the same steps.`),
  page(6, `## Mixed Numbers and Improper Fractions

Sometimes a fraction is worth more than one whole. A fraction whose numerator is bigger than or equal to its denominator is called an improper fraction, such as 7/4. Another way to write this amount is as a mixed number, which has a whole number part and a fraction part. The fraction 7/4 equals 1 3/4, which we read as one and three quarters.

To change an improper fraction into a mixed number, divide the numerator by the denominator. For 11/3, dividing 11 by 3 gives 3 with a remainder of 2. The quotient 3 is the whole number and the remainder 2 becomes the new numerator, so 11/3 = 3 2/3.

To go the other way, multiply the whole number by the denominator and add the numerator. For 2 3/5, multiply 2 x 5 = 10, then add 3 to get 13. The improper fraction is 13/5. A proper fraction, like 3/5, has a numerator smaller than its denominator, so it is always less than one. Mixed numbers appear in recipes, such as 1 1/2 cups of flour. Improper fractions are usually easier to use when multiplying and dividing fractions later on.`),
];
