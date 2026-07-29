; =============================================================
;  自定义卸载逻辑
;  在卸载“贪吃蛇大冒险”时，询问用户是否清除本地保存的游戏数据
;  （最高分记录等 localStorage 数据，存放于 %APPDATA% 下）
; =============================================================

!macro customUnInstall
  ; 弹窗询问：是 = 删除本地数据，否 = 保留
  MessageBox MB_YESNO|MB_ICONQUESTION \
    "是否清除本地保存的游戏数据？$\r$\n$\r$\n包括：最高分记录等。$\r$\n选择「是」将彻底删除，选择「否」则保留。" \
    IDYES clearLocalData IDNO keepLocalData

  clearLocalData:
    ; 删除应用的用户数据目录（localStorage / 缓存等都在里面）
    ; ${APP_FILENAME} 由 electron-builder 定义，等于 productName（贪吃蛇大冒险）
    RMDir /r "$APPDATA\${APP_FILENAME}"
    DetailPrint "已清除本地游戏数据：$APPDATA\${APP_FILENAME}"
    Goto doneClear

  keepLocalData:
    DetailPrint "已保留本地游戏数据。"

  doneClear:
!macroend
