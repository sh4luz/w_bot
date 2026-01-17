# 1. Node.js 20 භාවිතා කරමු
FROM node:20-bullseye

# 2. වැඩ කරන ෆෝල්ඩරය හදනවා
WORKDIR /home/node/app

# 3. System Dependencies (Skia-Canvas සහ Python සඳහා අවශ්‍ය සියල්ල)
# මෙතන මම fontconfig සහ අනිත් ග්‍රැෆික් කෑලි එකතු කළා 👇
RUN apt-get update && \
    apt-get install -y \
    python3 \
    python3-pip \
    libgl1 \
    libglib2.0-0 \
    libnss3 \
    libatk1.0-0 \
    libatk-bridge2.0-0 \
    libcups2 \
    libdrm2 \
    libxkbcommon0 \
    libxcomposite1 \
    libxdamage1 \
    libxrandr2 \
    libgbm1 \
    libasound2 \
    fontconfig \
    libfontconfig1 \
    && rm -rf /var/lib/apt/lists/*

# 4. Package files කොපි කරනවා
COPY package*.json ./

# 5. Node Packages ඉන්ස්ටෝල් කරනවා
RUN npm install

# 6. requirements.txt (Python) තිබේ නම් කොපි කර ඉන්ස්ටෝල් කරනවා
COPY requirements.txt ./
RUN pip3 install --no-cache-dir -r requirements.txt || true

# 7. ඉතිරි ෆයිල් ඔක්කොම කොපි කරනවා
COPY . .

# 8. Permissions හදනවා (Koyeb ආරක්ෂාවට)
RUN chown -R node:node /home/node/app

# 9. Node යූසර් විදිහට රන් කරනවා
USER node

# 10. බොට් ස්ටාර්ට් කරන කමාන්ඩ් එක (Ignition Key)
CMD ["node", "start.js"]
