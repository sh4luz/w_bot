# 1. පදනම විදිහට Node.js ගන්නවා (Debian based - Python දාන්න ලේසියි)
FROM node:20-bullseye

# 2. වැඩ කරන ෆෝල්ඩර් එක හදනවා
WORKDIR /home/node/app

# 3. System එක අප්ඩේට් කරලා Python සහ OpenCV වලට ඕන කෑලි දාගන්නවා
# libgl1 කියන්නේ OpenCV වැඩ කරන්න අත්‍යවශ්‍ය කෑල්ලක්
RUN apt-get update && \
    apt-get install -y \
    python3 \
    python3-pip \
    libgl1 \
    libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# 4. මුලින්ම package.json ටික දාගන්නවා (Cache වෙන්න ලේසියි)
COPY package*.json ./

# 5. Node Packages ඉන්ස්ටෝල් කරනවා
RUN npm install

# 6. requirements.txt එක කොපි කරලා Python කෑලි ටික දාගන්නවා
COPY requirements.txt ./
RUN pip3 install --no-cache-dir -r requirements.txt

# 7. ඉතුරු ෆයිල් ඔක්කොම කොපි කරනවා
COPY . .

# 8. අයිතිය Node යූසර්ට දෙනවා (Koyeb ආරක්ෂාවට)
RUN chown -R node:node /home/node/app

# 9. Node යූසර් විදිහට රන් කරනවා
USER node

# 10. බොට් ස්ටාර්ට් කරන කමාන්ඩ් එක

CMD ["node", "launcher.js"]
