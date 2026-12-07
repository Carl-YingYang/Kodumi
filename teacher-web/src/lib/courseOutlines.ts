/**
 * GENERATED FILE - do not edit by hand.
 * Source of truth: /data/courses/*.json
 * Regenerate: node teacher-web/scripts/generate-course-outlines.mjs
 *
 * Unit/lesson outlines of the bundled catalog courses so the instructor web
 * can build assignment pickers with real titles (never typed internal ids).
 */

export interface OutlineLesson {
  id: string;
  title: string;
  questionCount: number;
}

export interface OutlineUnit {
  id: string;
  title: string;
  lessons: OutlineLesson[];
  /** Unit test target (already formatted as an exam id). */
  unitTest: { id: string; title: string; questionCount: number } | null;
}

export interface CourseOutline {
  id: string;
  title: string;
  language: string;
  units: OutlineUnit[];
  /** Final test target (already formatted as an exam id). */
  finalTest: { id: string; title: string; questionCount: number } | null;
}

export const COURSE_OUTLINES: CourseOutline[] = [
  {
    "id": "python-foundations",
    "title": "Python Foundations",
    "language": "python",
    "units": [
      {
        "id": "m1",
        "title": "First Steps",
        "lessons": [
          {
            "id": "l01-what-is-python",
            "title": "What is Python?",
            "questionCount": 11
          },
          {
            "id": "l02-using-print",
            "title": "Using print()",
            "questionCount": 11
          },
          {
            "id": "l03-comments",
            "title": "Comments",
            "questionCount": 10
          },
          {
            "id": "l04-variables",
            "title": "Variables",
            "questionCount": 10
          },
          {
            "id": "l05-data-types",
            "title": "Basic Data Types",
            "questionCount": 11
          }
        ],
        "unitTest": {
          "id": "module:python-foundations:m1",
          "title": "First Steps test",
          "questionCount": 10
        }
      },
      {
        "id": "m2",
        "title": "Logic and Conditions",
        "lessons": [
          {
            "id": "l06-arithmetic",
            "title": "Arithmetic Operators",
            "questionCount": 11
          },
          {
            "id": "l07-comparisons",
            "title": "Comparison Operators",
            "questionCount": 11
          },
          {
            "id": "l08-if-else",
            "title": "If and Else",
            "questionCount": 11
          },
          {
            "id": "l09-booleans",
            "title": "Boolean Values",
            "questionCount": 11
          },
          {
            "id": "l10-while-loops",
            "title": "Basic While Loops",
            "questionCount": 11
          }
        ],
        "unitTest": {
          "id": "module:python-foundations:m2",
          "title": "Logic and Conditions test",
          "questionCount": 10
        }
      },
      {
        "id": "m3",
        "title": "Repetition and Reuse",
        "lessons": [
          {
            "id": "l11-for-loops",
            "title": "For Loops",
            "questionCount": 11
          },
          {
            "id": "l12-lists",
            "title": "Lists",
            "questionCount": 11
          },
          {
            "id": "l13-functions",
            "title": "Functions",
            "questionCount": 11
          },
          {
            "id": "l14-debugging",
            "title": "Simple Debugging",
            "questionCount": 11
          },
          {
            "id": "l15-problem-solving",
            "title": "Basic Problem-Solving",
            "questionCount": 11
          }
        ],
        "unitTest": {
          "id": "module:python-foundations:m3",
          "title": "Repetition and Reuse test",
          "questionCount": 12
        }
      }
    ],
    "finalTest": {
      "id": "course:python-foundations",
      "title": "Python Foundations final test",
      "questionCount": 16
    }
  },
  {
    "id": "csharp-foundations",
    "title": "C# Foundations",
    "language": "csharp",
    "units": [
      {
        "id": "m1",
        "title": "First Steps",
        "lessons": [
          {
            "id": "l01-what-is-csharp",
            "title": "What is C#?",
            "questionCount": 11
          },
          {
            "id": "l02-console-output",
            "title": "Using Console.WriteLine()",
            "questionCount": 11
          },
          {
            "id": "l03-comments",
            "title": "Comments",
            "questionCount": 10
          },
          {
            "id": "l04-variables",
            "title": "Variables",
            "questionCount": 10
          },
          {
            "id": "l05-data-types",
            "title": "Data Types",
            "questionCount": 11
          }
        ],
        "unitTest": {
          "id": "module:csharp-foundations:m1",
          "title": "First Steps test",
          "questionCount": 10
        }
      },
      {
        "id": "m2",
        "title": "Logic and Conditions",
        "lessons": [
          {
            "id": "l06-arithmetic",
            "title": "Arithmetic Operators",
            "questionCount": 11
          },
          {
            "id": "l07-comparisons",
            "title": "Comparisons",
            "questionCount": 11
          },
          {
            "id": "l08-if-else",
            "title": "if / else",
            "questionCount": 11
          },
          {
            "id": "l09-booleans",
            "title": "Booleans and Logic",
            "questionCount": 11
          },
          {
            "id": "l10-while-loops",
            "title": "While Loops",
            "questionCount": 11
          }
        ],
        "unitTest": {
          "id": "module:csharp-foundations:m2",
          "title": "Logic and Conditions test",
          "questionCount": 10
        }
      },
      {
        "id": "m3",
        "title": "Repetition and Reuse",
        "lessons": [
          {
            "id": "l11-for-loops",
            "title": "For Loops",
            "questionCount": 11
          },
          {
            "id": "l12-lists",
            "title": "Lists",
            "questionCount": 11
          },
          {
            "id": "l13-methods",
            "title": "Methods",
            "questionCount": 11
          },
          {
            "id": "l14-debugging",
            "title": "Finding Bugs",
            "questionCount": 11
          },
          {
            "id": "l15-problem-solving",
            "title": "Put It Together",
            "questionCount": 11
          }
        ],
        "unitTest": {
          "id": "module:csharp-foundations:m3",
          "title": "Repetition and Reuse test",
          "questionCount": 10
        }
      }
    ],
    "finalTest": {
      "id": "course:csharp-foundations",
      "title": "C# Foundations final test",
      "questionCount": 16
    }
  }
];

export function courseOutlineFor(courseId: string): CourseOutline | undefined {
  return COURSE_OUTLINES.find((c) => c.id === courseId);
}
