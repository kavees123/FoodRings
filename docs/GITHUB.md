# Publish this source on GitHub

1. Extract FoodRings-1.8.2-GitHub-Source.zip into an empty directory.
2. Create an empty repository called FoodRings in your GitHub account.
   Leave initialization with a README, license or ignore file disabled
   because they are already provided here.
3. Open a terminal in the extracted FoodRings directory. On Windows,
   use Git Bash or PowerShell with Git and Python installed.
4. Inspect the tree and initialize the local repository:

       git init
       git add .
       python3 tools/public/check_tree.py
       git status
       git diff --cached --stat

   Review the output. Keep private data and signing credentials out of
   the staged files. All compiled runtime dependencies, local menus and
   build outputs are ignored by the supplied rules. Do not force-add them.
5. Make the first commit and connect it to your empty repository. Replace
   YOUR_USERNAME with your GitHub username:

       git commit -m "Initial public source release of FoodRings"
       git branch -M main
       git remote add origin https://github.com/YOUR_USERNAME/FoodRings.git
       git push -u origin main

   Your normal GitHub authentication is handled by Git or its credential
   manager. Do not write an access token into project files or the remote URL.
   GitHub may require your Git author identity; you may use your account's
   GitHub-provided no-reply commit email if you prefer.

6. In GitHub, inspect the repository contents and Security settings.
   Enable secret scanning and push protection. Enable private vulnerability
   reporting if available. The included workflow runs offline source tests.
7. Confirm the README renders, including its sample widget preview.

You are publishing source code and synthetic test data, not the installed
APK or your personal food logs. This repository uses MIT for original
code alongside separate third-party notices. Review the license choice
before making the repository public. Do not publish the locally restored
private menu data or compiled APK containing it unless you establish the
needed redistribution rights.
