const express = require('express');
const bodyParser = require('body-parser');
const admin = require('firebase-admin');
const path = require('path');
const session = require('express-session');
const bcrypt = require('bcryptjs');

const app = express();
const port = process.env.PORT || 3000;

// TODO: Initialize Firebase once the serviceAccountKey.json is populated by the user
const serviceAccount = require('./serviceAccountKey.json');
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});
const db = admin.firestore();

// Middleware setup
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(bodyParser.urlencoded({ extended: true }));
app.use(session({
    secret: 'daily-coding-analyzer-secret-key',
    resave: false,
    saveUninitialized: false
}));

// Set session variable globally for EJS templates
app.use((req, res, next) => {
    res.locals.userEmail = req.session.userEmail || null;
    next();
});

// Routing
app.get('/', requireAuth, (req, res) => {
    res.render('index');
});

// Authentication Routes
app.get('/signup', (req, res) => {
    res.render('signup', { error: null });
});

app.post('/signup', async (req, res) => {
    const { email, password } = req.body;
    try {
        // Check if user exists
        const userRef = db.collection('users').doc(email);
        const doc = await userRef.get();
        if (doc.exists) {
            return res.render('signup', { error: 'Account with this email already exists.' });
        }
        // Create user
        const hashedPassword = await bcrypt.hash(password, 10);
        await userRef.set({ email: email, password: hashedPassword });
        
        req.session.userEmail = email; // Log them in
        res.redirect('/');
    } catch (err) {
        console.error(err);
        res.render('signup', { error: 'An error occurred during signup.' });
    }
});

app.get('/login', (req, res) => {
    res.render('login', { error: null, success: null });
});

app.post('/login', async (req, res) => {
    const { email, password } = req.body;
    try {
        const userRef = db.collection('users').doc(email);
        const doc = await userRef.get();
        
        if (!doc.exists) {
            return res.render('login', { error: 'Invalid email or password.' });
        }
        
        const user = doc.data();
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.render('login', { error: 'Invalid email or password.' });
        }
        
        req.session.userEmail = email;
        res.redirect('/');
    } catch (err) {
        console.error(err);
        res.render('login', { error: 'An error occurred during login.' });
    }
});

app.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/login');
});

// Middleware to protect routes that require auth
function requireAuth(req, res, next) {
    if (!req.session.userEmail) {
        return res.redirect('/login');
    }
    next();
}

// Helper for error parsing (Placeholder)
function analyzeError(errorText) {
    let errorType = 'Logical Error / Undetermined';
    let explanation = 'This does not appear to be a standard compile-time or runtime error. It is likely a logical error where the code runs but produces incorrect results, or an error format we don\'t recognize.';
    let fix = 'Review your algorithmic logic. Use print statements or a debugger to trace the flow of execution and variable values at each step.';
    let correctedCode = '// Generic debugging example:\nSystem.out.println("Variable x = " + x); // Check intermediate values\n// Ensure your loop conditions and math are doing what you intend.';

    // Safe lowercase matching
    const lowerText = (errorText || '').toLowerCase();

    // -------------------------------------------------------------
    // Java Errors
    // -------------------------------------------------------------
    if (lowerText.includes('nullpointerexception')) {
        errorType = 'Runtime Error: NullPointerException (Java)';
        explanation = 'You are trying to access or call a method on an object reference that is `null` instead of pointing to an actual instance.';
        fix = 'Initialize the object before using it, or add null checks (e.g., `if (obj != null)`).';
        correctedCode = 'if (myObject != null) {\n    myObject.doSomething(); \n}\n// Or initialize it:\nMyClass myObject = new MyClass();';
    } 
    else if (lowerText.includes('cannot find symbol') || lowerText.includes('class not found') || lowerText.includes('noclassdeffounderror')) {
        errorType = 'Compile-Time Error: Cannot Find Symbol / Class Not Found (Java)';
        explanation = 'The Java compiler cannot find a variable, method, or class you are trying to reference.';
        fix = 'Check for case-sensitive typos in variable/class names, ensure you have imported the required classes, and that the referenced item is defined in the current scope.';
        correctedCode = 'import java.util.List; // Make sure imports exist\n\nint myVariable = 10; // Make sure variables exist in scope\nSystem.out.println(myVariable);';
    } 
    else if (lowerText.includes('arrayindexoutofboundsexception')) {
        errorType = 'Runtime Error: ArrayIndexOutOfBoundsException (Java)';
        explanation = 'You are trying to access an array element at an index that is less than 0 or greater than/equal to the array size.';
        fix = 'Ensure your loop conditions or array accesses stay within the bounds of `0` to `array.length - 1`.';
        correctedCode = 'int[] arr = {1, 2, 3};\nfor(int i = 0; i < arr.length; i++) { // Use < instead of <=\n    System.out.println(arr[i]);\n}';
    }
    else if (lowerText.includes('\'; expected') || lowerText.includes('missing return statement')) {
        errorType = 'Compile-Time Error: Syntax Error (Java)';
        explanation = 'You have a syntax mistake, such as a missing semicolon (;) at the end of a statement, or a method is declared to return a value but it doesn\'t.';
        fix = 'Check the specific line mentioned in the error and ensure all statements end with `;` or that a proper `return` is provided.';
        correctedCode = 'int calculate() {\n    int a = 5;\n    int b = 10; // Missing semicolon fixed here\n    return a + b; // Missing return added here\n}';
    }
    // -------------------------------------------------------------
    // Python Errors
    // -------------------------------------------------------------
    else if (lowerText.includes('indentationerror') || lowerText.includes('taberror')) {
        errorType = 'Compile-Time / Syntax Error: IndentationError (Python)';
        explanation = 'Python expects consistent indentation to define code blocks, but found a mismatch (e.g., mixed tabs/spaces or incorrect block depth).';
        fix = 'Ensure you are uniformly using 4 spaces for each indentation level and NEVER mix tabs and spaces.';
        correctedCode = 'def my_function():\n    print("First line") # 4 spaces\n    print("Second line") # Exactly matching 4 spaces';
    } 
    else if (lowerText.includes('typeerror')) {
        errorType = 'Runtime Error: TypeError (Python)';
        explanation = 'An operation or function is applied to an object of an inappropriate type (like trying to add a string and an integer directly).';
        fix = 'Check the data types of the variables involved. Cast them accordingly using `str()`, `int()`, etc.';
        correctedCode = 'age = 25\n# Cannot concatenate string and int directly. Convert int to string:\nmessage = "I am " + str(age) + " years old."';
    }
    else if (lowerText.includes('nameerror') && lowerText.includes('is not defined')) {
        errorType = 'Runtime / Logical Error: NameError (Python)';
        explanation = 'You are trying to use a variable or function name that has not been defined yet or is misspelled.';
        fix = 'Ensure the variable/function is defined before you use it and check for spelling/capitalization mistakes.';
        correctedCode = 'my_variable = "Hello" # Define the variable first\nprint(my_variable) # Use the correct spelling';
    }
    else if (lowerText.includes('syntaxerror: invalid syntax')) {
        errorType = 'Compile-Time Error: SyntaxError (Python)';
        explanation = 'The Python interpreter cannot parse your code. Usually caused by missing colons (:), unclosed parentheses, or misspelled keywords.';
        fix = 'Check the line indicated, specifically looking for missing closing brackets `)`, quotation marks `""`, or colons `:` at the end of `if/for/def` statements.';
        correctedCode = 'if num > 0: # Missing colon fixed\n    print("Positive")\n\nmy_list = [1, 2, 3] # Unclosed bracket fixed';
    }
    else if (lowerText.includes('indexerror') && lowerText.includes('out of range')) {
        errorType = 'Runtime Error: IndexError (Python)';
        explanation = 'Similar to ArrayIndexOutOfBounds in Java, you are trying to access an index of a list/tuple that does not exist.';
        fix = 'Ensure your indexes are less than `len(my_list)`.';
        correctedCode = 'my_list = [10, 20, 30]\n# Valid indexes are 0, 1, and 2.\nitem = my_list[2] # Safe access';
    }
    // -------------------------------------------------------------
    // Generic Fallbacks
    // -------------------------------------------------------------
    else if (lowerText.includes('exception in thread') || lowerText.includes('traceback') || lowerText.includes('runtimeerror')) {
        errorType = 'Runtime Error';
        explanation = 'The program crashed while it was running. This happens when the code is syntactically correct but tries to do an invalid operation.';
        fix = 'Check the specific line number mentioned in the stack trace. The variables or state at that line caused the crash.';
        correctedCode = 'try {\n    // Wrap your risky code in a try-catch block to handle the exception gracefully\n    performRiskyOperation();\n} catch (Exception e) {\n    System.out.println("Error occurred: " + e.getMessage());\n}';
    }
    else if (lowerText.includes('error:') || lowerText.includes('compilation failed') || lowerText.includes('syntax')) {
        errorType = 'Compile-Time Error';
        explanation = 'The code could not be compiled or parsed because it contains invalid syntax or unknown variables.';
        fix = 'Check the line number mentioned in the error. Look for missing semicolons, unmatched brackets, or misspelled keywords.';
        correctedCode = '// Example: Fixing a generic syntax error\n// Before: int x = 5\n// After: \nint x = 5; // Added matching semicolon\n\n// Before: if (x > 0) {\n// After: \nif (x > 0) { // Make sure brackets are closed\n    System.out.println("x is positive");\n}';
    }

    return { errorType, explanation, fix, correctedCode };
}

app.post('/analyze', requireAuth, async (req, res) => {
    const errorText = req.body.errorText;
    const analysis = analyzeError(errorText);

    // TODO: Save to Firestore
    try {
        await db.collection('errorLogs').add({
            errorText: errorText,
            timestamp: admin.firestore.FieldValue.serverTimestamp(),
            userEmail: req.session.userEmail
        });
    } catch (err) {
        console.error("Error saving to Firestore:", err);
    }

    res.render('result', { 
        errorType: analysis.errorType,
        explanation: analysis.explanation,
        fix: analysis.fix,
        correctedCode: analysis.correctedCode,
        originalError: errorText
    });
});

app.get('/history', requireAuth, async (req, res) => {
    let errors = [];
    try {
        const snapshot = await db.collection('errorLogs')
                           .where('userEmail', '==', req.session.userEmail)
                           .get();
                           
        let rawDocs = [];
        snapshot.forEach(doc => {
            rawDocs.push(doc.data());
        });
        
        // Sort in memory to avoid needing a Firestore composite index
        rawDocs.sort((a, b) => {
            const timeA = a.timestamp ? a.timestamp.toDate().getTime() : 0;
            const timeB = b.timestamp ? b.timestamp.toDate().getTime() : 0;
            return timeB - timeA;
        });
        
        // Limit to 50
        rawDocs.slice(0, 50).forEach(data => {
            let timeString = 'Just now';
            if (data.timestamp && data.timestamp.toDate) {
                timeString = data.timestamp.toDate().toLocaleString();
            }
            errors.push({
                errorText: data.errorText,
                timestamp: timeString
            });
        });
    } catch (err) {
        console.error("Error fetching from Firestore:", err);
        // Fallback or ignore is fine
    }
    res.render('history', { errors });
});

app.listen(port, () => {
    console.log(`Daily Coding Error Analyzer running on http://localhost:${port}`);
});
