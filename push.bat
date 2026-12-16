@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo GitHub に変更を送ります...
git add .
git commit -m "update"
git push
echo.
echo 終わりました。数分後に https://natsuki-stack.github.io/pitari/ に反映されます。
echo ※ js や css を変えたときは、sw.js の VERSION を上げると、iPhone でも新しい版に切り替わります。
pause
